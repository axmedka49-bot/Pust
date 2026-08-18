'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, ListChecks, Pencil, Plus, Save, Trash2, Users, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  getLecturerAssignments,
  getLecturerAssignmentSemesters,
  getLecturerAssignmentClasses,
  getAssignmentRoster,
  createLecturerAssignment,
  updateLecturerAssignment,
  deleteLecturerAssignment,
  AssignmentSummary,
  AssignmentPayload,
} from '@/lib/lecturer-api';
import { getLecturerOverview } from '@/lib/lecturer-api';
import { PageHeading } from '@/components/page-heading';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

interface QuestionOption {
  text: string;
  isCorrect: boolean;
}

interface QuestionForm {
  prompt: string;
  points: number;
  options: QuestionOption[];
}

interface FormState {
  title: string;
  courseId: string;
  semesterId: string;
  class: string;
  type: 'DIRECT' | 'MCQ';
  description: string;
  dueAt: string;
  maxMarks: number;
  published: boolean;
  allowLate: boolean;
  weightPct: number;
  questions: QuestionForm[];
}

const EMPTY_FORM: FormState = {
  title: '',
  courseId: '',
  semesterId: '',
  class: '',
  type: 'DIRECT',
  description: '',
  dueAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
  maxMarks: 100,
  published: true,
  allowLate: false,
  weightPct: 10,
  questions: [],
};

function toForm(a: AssignmentSummary): FormState {
  return {
    title: a.title,
    courseId: a.course.id,
    semesterId: a.semester?.id ?? '',
    class: a.class ?? '',
    type: a.type === 'MCQ' ? 'MCQ' : 'DIRECT',
    description: a.description ?? '',
    dueAt: a.dueAt.slice(0, 10),
    maxMarks: a.maxMarks,
    published: a.published,
    allowLate: a.allowLate,
    weightPct: a.weightPct ?? 10,
    questions: (a.questions ?? []).map((q) => ({
      prompt: q.prompt,
      points: q.points ?? 1,
      options: (q.options ?? []).map((o) => ({ text: o.text, isCorrect: o.isCorrect ?? false })),
    })),
  };
}

function toPayload(f: FormState, sendQuestions: boolean): AssignmentPayload {
  return {
    title: f.title,
    courseId: f.courseId,
    semesterId: f.semesterId || undefined,
    class: f.class || undefined,
    type: f.type,
    description: f.description || undefined,
    dueAt: new Date(`${f.dueAt}T23:59:00`).toISOString(),
    maxMarks: Number(f.maxMarks) || 100,
    published: f.published,
    allowLate: f.allowLate,
    weightPct: Number(f.weightPct) || 10,
    ...(sendQuestions
      ? {
          questions: f.questions
            .filter((q) => q.prompt.trim())
            .map((q) => ({
              prompt: q.prompt,
              points: Number(q.points) || 1,
              ...(f.type === 'MCQ'
                ? { options: q.options.filter((o) => o.text.trim()).map((o) => ({ text: o.text, isCorrect: o.isCorrect })) }
                : {}),
            })),
        }
      : {}),
  };
}

export default function AssignmentsPage() {
  const qc = useQueryClient();
  const [courseFilter, setCourseFilter] = useState('');
  const [semesterFilter, setSemesterFilter] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [editing, setEditing] = useState<AssignmentSummary | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [questionsTouched, setQuestionsTouched] = useState(false);

  const overview = useQuery({ queryKey: ['lecturer-overview'], queryFn: getLecturerOverview });
  const semesters = useQuery({ queryKey: ['lecturer-assignment-semesters'], queryFn: getLecturerAssignmentSemesters });
  const classes = useQuery({ queryKey: ['lecturer-assignment-classes'], queryFn: getLecturerAssignmentClasses });

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['lecturer-assignments', courseFilter, semesterFilter, classFilter],
    queryFn: () =>
      getLecturerAssignments({
        courseId: courseFilter || undefined,
        semesterId: semesterFilter || undefined,
        class: classFilter || undefined,
      }),
  });

  const roster = useQuery({
    queryKey: ['lecturer-assignment-roster', form.courseId, form.semesterId, form.class],
    queryFn: () => getAssignmentRoster(form.courseId, form.semesterId || undefined, form.class || undefined),
    enabled: !!form.courseId && showForm,
  });

  const refresh = () => qc.invalidateQueries({ queryKey: ['lecturer-assignments'] });

  const save = useMutation({
    mutationFn: () =>
      editing
        ? updateLecturerAssignment(editing.id, toPayload(form, questionsTouched))
        : createLecturerAssignment(toPayload(form, true)),
    onSuccess: () => {
      toast.success(editing ? 'Assignment updated' : 'Assignment created and assigned to all students');
      setShowForm(false);
      setEditing(null);
      setForm(EMPTY_FORM);
      setQuestionsTouched(false);
      refresh();
      qc.invalidateQueries({ queryKey: ['lecturer-overview'] });
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteLecturerAssignment(id),
    onSuccess: () => {
      toast.success('Assignment deleted');
      refresh();
      qc.invalidateQueries({ queryKey: ['lecturer-overview'] });
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const courses = overview.data?.courses ?? [];
  const assignments = data?.assignments ?? [];
  const rosterStudents = roster.data?.students ?? [];

  const startEdit = (a: AssignmentSummary) => {
    setEditing(a);
    setForm(toForm(a));
    setQuestionsTouched(false);
    setShowForm(true);
  };

  const startCreate = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM, courseId: courseFilter, semesterId: semesterFilter, class: classFilter });
    setQuestionsTouched(false);
    setShowForm(true);
  };

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((p) => ({ ...p, [key]: value }));

  const addQuestion = () => {
    setForm((p) => ({ ...p, questions: [...p.questions, { prompt: '', points: 1, options: [] }] }));
    setQuestionsTouched(true);
  };
  const removeQuestion = (i: number) => {
    setForm((p) => ({ ...p, questions: p.questions.filter((_, idx) => idx !== i) }));
    setQuestionsTouched(true);
  };
  const setQuestion = (i: number, patch: Partial<QuestionForm>) => {
    setForm((p) => ({ ...p, questions: p.questions.map((q, idx) => (idx === i ? { ...q, ...patch } : q)) }));
    setQuestionsTouched(true);
  };
  const addOption = (i: number) => {
    setForm((p) => ({
      ...p,
      questions: p.questions.map((q, idx) =>
        idx === i ? { ...q, options: [...q.options, { text: '', isCorrect: q.options.length === 0 }] } : q,
      ),
    }));
    setQuestionsTouched(true);
  };
  const setOption = (i: number, oi: number, patch: Partial<QuestionOption>) => {
    setForm((p) => ({
      ...p,
      questions: p.questions.map((q, idx) =>
        idx === i ? { ...q, options: q.options.map((o, oidx) => (oidx === oi ? { ...o, ...patch } : o)) } : q,
      ),
    }));
    setQuestionsTouched(true);
  };
  const removeOption = (i: number, oi: number) => {
    setForm((p) => ({
      ...p,
      questions: p.questions.map((q, idx) =>
        idx === i ? { ...q, options: q.options.filter((_, oidx) => oidx !== oi) } : q,
      ),
    }));
    setQuestionsTouched(true);
  };
  const markCorrect = (i: number, oi: number) => {
    setForm((p) => ({
      ...p,
      questions: p.questions.map((q, idx) =>
        idx === i ? { ...q, options: q.options.map((o, oidx) => ({ ...o, isCorrect: oidx === oi })) } : q,
      ),
    }));
    setQuestionsTouched(true);
  };

  return (
    <div className="space-y-6">
      <PageHeading
        title="Assignments"
        description="Create assignments (typed answers, document uploads or multiple choice), assign them to all students in a course, then grade who finished."
        backHref="/lecturer"
        backLabel="Dashboard"
        actions={
          <Button onClick={startCreate}>
            <Plus className="mr-2 h-4 w-4" /> New assignment
          </Button>
        }
      />

      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">Course</span>
          <select
            value={courseFilter}
            onChange={(e) => setCourseFilter(e.target.value)}
            className="h-9 min-w-56 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="">All my courses</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} — {c.title}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">Semester</span>
          <select
            value={semesterFilter}
            onChange={(e) => setSemesterFilter(e.target.value)}
            className="h-9 min-w-48 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="">All semesters</option>
            {(semesters.data?.data ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">Class</span>
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="h-9 min-w-32 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="">All classes</option>
            {(classes.data?.data ?? []).map((c) => (
              <option key={c} value={c}>
                Class {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {showForm ? (
        <Card className="border-primary/40">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="flex items-center gap-2 text-base">
              <FileText className="h-5 w-5" /> {editing ? 'Edit assignment' : 'New assignment'}
            </CardTitle>
            <Button variant="ghost" size="sm" onClick={() => { setShowForm(false); setEditing(null); }}>
              <X className="h-4 w-4" />
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="title">Title</Label>
                <Input id="title" value={form.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Assignment 4: Recursion" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="course">Course (subject)</Label>
                <select
                  id="course"
                  value={form.courseId}
                  onChange={(e) => set('courseId', e.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="">Select course…</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="semester">Semester</Label>
                <select
                  id="semester"
                  value={form.semesterId}
                  onChange={(e) => set('semesterId', e.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="">No semester</option>
                  {(semesters.data?.data ?? []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="class">Class (optional)</Label>
                <Input
                  id="class"
                  list="grade-classes"
                  placeholder="e.g. A or B — blank means whole course"
                  value={form.class}
                  onChange={(e) => set('class', e.target.value)}
                />
                <datalist id="grade-classes">
                  {(classes.data?.data ?? []).map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="due">Due date</Label>
                <Input id="due" type="date" value={form.dueAt} onChange={(e) => set('dueAt', e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="marks">Max marks</Label>
                <Input id="marks" type="number" min={1} value={form.maxMarks} onChange={(e) => set('maxMarks', Number(e.target.value))} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="weight">Weight %</Label>
                <Input id="weight" type="number" min={0} max={100} value={form.weightPct} onChange={(e) => set('weightPct', Number(e.target.value))} />
              </div>
              <div className="flex items-end gap-4 pb-1 sm:col-span-2">
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={form.published} onChange={(e) => set('published', e.target.checked)} className="h-4 w-4" />
                  Published
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={form.allowLate} onChange={(e) => set('allowLate', e.target.checked)} className="h-4 w-4" />
                  Allow late
                </label>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Assignment type</Label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => { set('type', 'DIRECT'); setQuestionsTouched(true); }}
                  className={`flex items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium transition-colors ${
                    form.type === 'DIRECT' ? 'border-primary bg-primary/10 text-primary' : 'border-input hover:bg-accent'
                  }`}
                >
                  <FileText className="h-4 w-4" /> Direct — students type answers or upload documents
                </button>
                <button
                  type="button"
                  onClick={() => { set('type', 'MCQ'); setQuestionsTouched(true); }}
                  className={`flex items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium transition-colors ${
                    form.type === 'MCQ' ? 'border-primary bg-primary/10 text-primary' : 'border-input hover:bg-accent'
                  }`}
                >
                  <ListChecks className="h-4 w-4" /> Multiple choice questions
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="desc">Description / instructions</Label>
              <Textarea id="desc" rows={3} value={form.description} onChange={(e) => set('description', e.target.value)} placeholder="Assignment brief…" />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-base">
                  {form.type === 'MCQ' ? 'Questions (multiple choice)' : 'Direct questions (optional)'}
                </Label>
                <Button size="sm" variant="outline" onClick={addQuestion}>
                  <Plus className="mr-1 h-4 w-4" /> Add question
                </Button>
              </div>
              {form.type === 'DIRECT' && form.questions.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No direct questions — students will just see the description and can type one answer and/or upload a document.
                </p>
              ) : null}
              {form.questions.map((q, i) => (
                <div key={i} className="space-y-2 rounded-md border border-input p-3">
                  <div className="flex items-start gap-2">
                    <div className="flex-1 space-y-1.5">
                      <Input
                        value={q.prompt}
                        placeholder={`Question ${i + 1}`}
                        onChange={(e) => setQuestion(i, { prompt: e.target.value })}
                      />
                    </div>
                    <div className="w-28 space-y-1.5">
                      <Input
                        type="number"
                        min={1}
                        value={q.points}
                        placeholder="Points"
                        onChange={(e) => setQuestion(i, { points: Number(e.target.value) || 1 })}
                      />
                    </div>
                    <Button size="sm" variant="ghost" className="text-destructive" onClick={() => removeQuestion(i)}>
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                  {form.type === 'MCQ' ? (
                    <div className="space-y-1.5 pl-2">
                      {q.options.map((o, oi) => (
                        <div key={oi} className="flex items-center gap-2">
                          <input
                            type="radio"
                            name={`correct-${i}`}
                            checked={o.isCorrect}
                            onChange={() => markCorrect(i, oi)}
                            title="Mark as the correct answer"
                            className="h-4 w-4"
                          />
                          <Input
                            value={o.text}
                            placeholder={`Option ${oi + 1}`}
                            onChange={(e) => setOption(i, oi, { text: e.target.value })}
                          />
                          <Button size="sm" variant="ghost" className="text-destructive" onClick={() => removeOption(i, oi)}>
                            <X className="h-4 w-4" />
                          </Button>
                        </div>
                      ))}
                      <Button size="sm" variant="outline" onClick={() => addOption(i)}>
                        <Plus className="mr-1 h-4 w-4" /> Add option
                      </Button>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>

            {form.courseId ? (
              <div className="rounded-md border border-input bg-muted/30 p-3">
                <div className="flex items-center gap-2 text-sm font-medium">
                  <Users className="h-4 w-4" /> Will be assigned to {roster.isFetching ? '…' : rosterStudents.length} student(s)
                </div>
                {rosterStudents.length > 0 ? (
                  <div className="mt-2 max-h-28 overflow-y-auto space-y-0.5 text-xs text-muted-foreground">
                    {rosterStudents.map((s) => (
                      <div key={s.studentProfileId}>
                        <span className="font-mono">{s.studentId}</span> — {s.name}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-1 text-xs text-muted-foreground">No students match this course, semester and class.</p>
                )}
              </div>
            ) : null}

            <div className="flex items-center gap-3">
              <Button
                onClick={() => save.mutate()}
                disabled={!form.title.trim() || !form.courseId || !form.dueAt || save.isPending}
              >
                {save.isPending ? 'Saving…' : (
                  <><Save className="mr-2 h-4 w-4" /> {editing ? 'Save changes' : `Create & assign to ${rosterStudents.length || ''} student(s)`}</>
                )}
              </Button>
              <Button variant="ghost" onClick={() => { setShowForm(false); setEditing(null); }}>
                Cancel
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <FileText className="h-5 w-5" /> Assignments
          </CardTitle>
          <CardDescription>{isLoading ? 'Loading…' : `${assignments.length} assignment(s)`}</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <Skeleton className="h-64 w-full" />
          ) : isError ? (
            <p className="text-sm text-destructive">Failed to load assignments. {(error as Error).message}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Assignment</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Course</TableHead>
                  <TableHead>Semester</TableHead>
                  <TableHead>Due</TableHead>
                  <TableHead>Submissions</TableHead>
                  <TableHead>Graded</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-28">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {assignments.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="py-8 text-center text-muted-foreground">
                      You have no assignments yet. Click “New assignment” to create one.
                    </TableCell>
                  </TableRow>
                ) : (
                  assignments.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell>
                        <Link href={`/lecturer/assignments/${a.id}`} className="font-medium hover:underline">
                          {a.title}
                        </Link>
                        {a.published ? null : <Badge variant="secondary" className="ml-2">Draft</Badge>}
                      </TableCell>
                      <TableCell>
                        {a.type === 'MCQ' ? (
                          <Badge variant="outline" className="gap-1"><ListChecks className="h-3 w-3" /> Quiz</Badge>
                        ) : (
                          <Badge variant="outline" className="gap-1"><FileText className="h-3 w-3" /> Direct</Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        {a.course.code}
                        <div className="text-xs text-muted-foreground">{a.course.title}</div>
                      </TableCell>
                      <TableCell>{a.semester?.name ?? '—'}</TableCell>
                      <TableCell className="text-sm">
                        {a.dueAt ? new Date(a.dueAt).toLocaleDateString() : '—'}
                      </TableCell>
                      <TableCell>{a.submittedCount ?? 0}</TableCell>
                      <TableCell>
                        <Badge variant={(a.gradedCount ?? 0) >= (a.totalStudents ?? 0) && a.totalStudents > 0 ? 'default' : 'secondary'}>
                          {a.gradedCount ?? 0} / {a.totalStudents ?? 0}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {!a.published ? (
                          <Badge variant="outline">Draft</Badge>
                        ) : (a.submittedCount ?? 0) === 0 ? (
                          <Badge variant="secondary">No submissions</Badge>
                        ) : (a.gradedCount ?? 0) < (a.submittedCount ?? 0) ? (
                          <Badge variant="outline">Awaiting grading</Badge>
                        ) : (
                          <Badge variant="default">Complete</Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          <Button size="sm" variant="ghost" onClick={() => startEdit(a)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-destructive hover:text-destructive"
                            disabled={remove.isPending}
                            onClick={() => {
                              if (confirm(`Delete assignment “${a.title}”? This cannot be undone.`)) remove.mutate(a.id);
                            }}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
