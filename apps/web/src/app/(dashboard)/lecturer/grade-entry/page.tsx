'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ClipboardList, Save } from 'lucide-react';
import { toast } from 'sonner';
import {
  getGradeEntryTemplates,
  getGradeEntryPrograms,
  getGradeEntryProgramCourses,
  getGradeEntrySession,
  saveExamMarks,
  saveItemScores,
} from '@/lib/lecturer-api';
import { PageHeading } from '@/components/page-heading';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

const TYPE_LABEL: Record<string, string> = {
  CONTINUOUS_ASSESSMENT: 'Continuous assessment',
  MIDTERM: 'Midterm',
  FINAL: 'Final',
  PRACTICAL: 'Practical',
  CAT: 'CAT',
  ATTENDANCE: 'Attendance',
};

export default function GradeEntryPage() {
  const qc = useQueryClient();
  const [templateId, setTemplateId] = useState('');
  const [programId, setProgramId] = useState('');
  const [courseId, setCourseId] = useState('');
  const [marks, setMarks] = useState<Record<string, string>>({});
  const [remarks, setRemarks] = useState<Record<string, string>>({});

  const templates = useQuery({ queryKey: ['lecturer-grade-templates'], queryFn: getGradeEntryTemplates });
  const programs = useQuery({
    queryKey: ['lecturer-grade-programs'],
    queryFn: getGradeEntryPrograms,
    enabled: !!templateId,
  });
  const courses = useQuery({
    queryKey: ['lecturer-grade-program-courses', programId],
    queryFn: () => getGradeEntryProgramCourses(programId),
    enabled: !!templateId && !!programId,
  });
  const session = useQuery({
    queryKey: ['lecturer-grade-session', templateId, programId, courseId],
    queryFn: () => getGradeEntrySession(templateId, programId, courseId),
    enabled: !!templateId && !!programId && !!courseId,
  });

  useEffect(() => {
    if (!session.data) return;
    const m: Record<string, string> = {};
    const r: Record<string, string> = {};
    for (const row of session.data.roster) {
      if (row.score !== null && row.score !== undefined) m[row.studentProfileId] = String(row.score);
      if (row.remarks) r[row.studentProfileId] = row.remarks;
    }
    setMarks(m);
    setRemarks(r);
  }, [session.data?.exam.id]);

  // Points typed against assessment items, keyed by student then item.
  const [points, setPoints] = useState<Record<string, string>>({});
  useEffect(() => setPoints({}), [templateId, programId, courseId]);
  const items = session.data?.items ?? [];

  const save = useMutation({
    mutationFn: () =>
      items.length
        ? saveItemScores(
            session.data!.exam.id,
            Object.entries(points).map(([key, v]) => {
              const [studentProfileId, itemId] = key.split(':');
              return { studentProfileId, itemId, score: v === '' ? null : Number(v) };
            }),
          )
        : saveExamMarks(
        session.data!.exam.id,
        (session.data?.roster ?? []).map((r) => ({
          studentProfileId: r.studentProfileId,
          score:
            marks[r.studentProfileId] !== undefined && marks[r.studentProfileId] !== ''
              ? Number(marks[r.studentProfileId])
              : r.score ?? undefined,
          remarks: remarks[r.studentProfileId] !== undefined ? remarks[r.studentProfileId] : r.remarks ?? undefined,
        })),
      ),
    onError: (e: Error) => toast.error(e.message),
    onSuccess: () => {
      toast.success('Marks saved');
      setPoints({});
      qc.invalidateQueries({ queryKey: ['lecturer-grade-session'] });
      qc.invalidateQueries({ queryKey: ['lecturer-overview'] });
    },
  });

  const maxMarks = session.data?.exam.maxMarks ?? 100;
  const rosterRows = session.data?.roster ?? [];

  return (
    <div className="space-y-6">
      <PageHeading
        title="Grade Entry"
        description="Pick a standard exam type, program and course, then enter marks for the roster."
        backHref="/lecturer"
        backLabel="Dashboard"
        actions={
          <Button
            onClick={() => save.mutate()}
            disabled={!session.data || save.isPending || (items.length > 0 && !Object.keys(points).length)}
          >
            {save.isPending ? 'Saving…' : (<><Save className="mr-2 h-4 w-4" /> Save marks</>)}
          </Button>
        }
      />

      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">Exam type</span>
          <select
            value={templateId}
            onChange={(e) => {
              setTemplateId(e.target.value);
              setProgramId('');
              setCourseId('');
              setMarks({});
              setRemarks({});
            }}
            className="h-9 min-w-52 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="">Select type…</option>
            {(templates.data?.templates ?? []).map((t) => (
              <option key={t.id} value={t.id}>
                {t.label} — max {t.maxMarks}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">Program</span>
          <select
            value={programId}
            onChange={(e) => {
              setProgramId(e.target.value);
              setCourseId('');
              setMarks({});
              setRemarks({});
            }}
            disabled={!templateId}
            className="h-9 min-w-56 rounded-md border border-input bg-background px-3 text-sm disabled:opacity-50"
          >
            <option value="">Select program…</option>
            {(programs.data?.programs ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.code})
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">Course</span>
          <select
            value={courseId}
            onChange={(e) => {
              setCourseId(e.target.value);
              setMarks({});
              setRemarks({});
            }}
            disabled={!programId}
            className="h-9 min-w-56 rounded-md border border-input bg-background px-3 text-sm disabled:opacity-50"
          >
            <option value="">Select course…</option>
            {(courses.data?.courses ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} — {c.title} ({c.students})
              </option>
            ))}
          </select>
        </div>
        <div className="flex-1" />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ClipboardList className="h-5 w-5" /> Marks entry
          </CardTitle>
          <CardDescription>
            {!templateId
              ? 'Choose an exam type to begin.'
              : !programId
                ? 'Select the program.'
                : !courseId
                  ? 'Select the course to load its students.'
                  : session.data
                    ? `${session.data.exam.title} · ${session.data.program.name} · max ${maxMarks} (${TYPE_LABEL[session.data.exam.type] ?? session.data.exam.type})`
                    : session.isLoading
                      ? 'Loading roster…'
                      : 'Could not open this exam session.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!templateId || !programId || !courseId ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Pick exam type, program and course to load the students registered for the course in that program.
            </p>
          ) : session.isLoading ? (
            <div className="space-y-2">
              {[...Array(6)].map((_, i) => (
                <Skeleton key={i} className="h-10" />
              ))}
            </div>
          ) : rosterRows.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No students are enrolled for this course in the selected program.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student</TableHead>
                  <TableHead>ID</TableHead>
                  {items.length ? (
                    <>
                      {items.map((i) => <TableHead key={i.id}>{i.name} / {i.maxMarks}</TableHead>)}
                      <TableHead>Total / {session.data!.assessmentMax}</TableHead>
                    </>
                  ) : (
                    <>
                      <TableHead className="w-36">Score / {maxMarks}</TableHead>
                      <TableHead>Remarks</TableHead>
                    </>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rosterRows.map((r) => (
                  <TableRow key={r.studentProfileId}>
                    <TableCell className="font-medium">{r.name}</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">{r.studentId}</TableCell>
                    {items.length ? (
                      <>
                        {items.map((i) => {
                          const key = `${r.studentProfileId}:${i.id}`;
                          return (
                            <TableCell key={i.id}>
                              <input
                                type="number"
                                min={0}
                                max={i.maxMarks}
                                step="any"
                                aria-label={`${i.name} for ${r.name}`}
                                value={points[key] ?? r.itemScores?.[i.id] ?? ''}
                                placeholder="—"
                                onChange={(e) => setPoints((p) => ({ ...p, [key]: e.target.value }))}
                                className="h-9 w-20 rounded-md border border-input bg-background px-3 text-sm"
                              />
                            </TableCell>
                          );
                        })}
                        <TableCell className="tabular-nums">
                          {Math.round(
                            items.reduce(
                              (sum, i) => sum + Number(points[`${r.studentProfileId}:${i.id}`] ?? r.itemScores?.[i.id] ?? 0),
                              0,
                            ) * 100,
                          ) / 100}
                        </TableCell>
                      </>
                    ) : (
                      <>
                        <TableCell>
                          <input
                            type="number"
                            min={0}
                            max={maxMarks}
                            value={marks[r.studentProfileId] ?? ''}
                            placeholder="—"
                            onChange={(e) => setMarks((p) => ({ ...p, [r.studentProfileId]: e.target.value }))}
                            className="h-9 w-28 rounded-md border border-input bg-background px-3 text-sm"
                          />
                        </TableCell>
                        <TableCell>
                          <input
                            type="text"
                            value={remarks[r.studentProfileId] ?? ''}
                            placeholder="Remarks…"
                            onChange={(e) => setRemarks((p) => ({ ...p, [r.studentProfileId]: e.target.value }))}
                            className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                          />
                        </TableCell>
                      </>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {session.data && (
        <p className="text-xs text-muted-foreground">
          <Badge variant="outline" className="mr-1">{session.data.exam.status}</Badge>
          {session.data.semester ? `Semester: ${session.data.semester.name}. ` : ''}Marks are saved against the auto-created exam “{session.data.exam.title}”. If the exam was created just now it will appear
          under Examinations as a draft.
        </p>
      )}
    </div>
  );
}