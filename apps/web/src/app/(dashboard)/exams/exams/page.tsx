'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileStack, Plus, Trash2, ListChecks } from 'lucide-react';
import { listExams, createExam, deleteExam, setExamStatus, type Exam, type ExamType } from '@/lib/exams-api';
import { assetList } from '@/lib/academics';
import { PageHeading } from '@/components/page-heading';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';

const TYPE_LABEL: Record<ExamType, string> = {
  CONTINUOUS_ASSESSMENT: 'Continuous assessment',
  MIDTERM: 'Midterm',
  FINAL: 'Final',
  PRACTICAL: 'Practical',
  CAT: 'CAT',
  ATTENDANCE: 'Attendance',
};

const TYPE_COLOR: Record<ExamType, 'default' | 'secondary' | 'destructive' | 'outline'> = {
  CONTINUOUS_ASSESSMENT: 'secondary',
  MIDTERM: 'default',
  FINAL: 'destructive',
  PRACTICAL: 'outline',
  CAT: 'secondary',
  ATTENDANCE: 'outline',
};

const STATUS_LABEL: Record<string, string> = { DRAFT: 'Draft', SCHEDULED: 'Scheduled', IN_PROGRESS: 'In progress', COMPLETED: 'Completed' };

export default function ExamsListPage() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['exams-list'], queryFn: () => listExams() });
  const courses = useQuery({ queryKey: ['academics-refs-courses'], queryFn: () => assetList('courses') });
  const semesters = useQuery({ queryKey: ['academics-refs-semesters'], queryFn: () => assetList('semesters') });

  const [f, setF] = useState<Record<string, string>>({ type: 'CONTINUOUS_ASSESSMENT' });
  const [feedback, setFeedback] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: () =>
      createExam({
        title: f.title ?? '',
        type: f.type ?? 'CONTINUOUS_ASSESSMENT',
        courseId: f.courseId || undefined,
        semesterId: f.semesterId || undefined,
        weightPct: f.weight ? Number(f.weight) : undefined,
        maxMarks: f.maxMarks ? Number(f.maxMarks) : undefined,
        date: f.date || undefined,
      }),
    onSuccess: (r: unknown) => {
      const created = r as { id: string };
      if (!created?.id) {
        setFeedback('Exam could not be created.');
        return;
      }
      setFeedback('Exam created.');
      setF({ title: '', type: 'CONTINUOUS_ASSESSMENT' });
      qc.invalidateQueries({ queryKey: ['exams-list'] });
    },
    onError: (e) => setFeedback((e as Error).message),
  });

  const remove = useMutation({
    mutationFn: deleteExam,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['exams-list'] }),
    onError: (e) => setFeedback((e as Error).message),
  });

  const advance = useMutation({
    mutationFn: (e: Exam) => setExamStatus(e.id, e.status === 'DRAFT' ? 'SCHEDULED' : e.status === 'SCHEDULED' ? 'IN_PROGRESS' : 'COMPLETED'),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['exams-list'] }),
    onError: (e) => setFeedback((e as Error).message),
  });

  return (
    <div className="space-y-6">
      <PageHeading title="Exams" description="Define examination sessions per course and drive them through the lifecycle." backHref="/exams" backLabel="Examinations" />

      {feedback ? <div className="rounded-md border border-primary/40 bg-primary/5 px-4 py-3 text-sm text-primary">{feedback}</div> : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Plus className="h-5 w-5" /> New exam
          </CardTitle>
          <CardDescription>Create a continuous assessment, midterm, final or practical exam.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-6">
            <div className="space-y-1.5 lg:col-span-2">
              <Label>Title</Label>
              <Input value={f.title ?? ''} onChange={(e) => setF((p) => ({ ...p, title: e.target.value }))} placeholder="CS101 Final Examination" />
            </div>
            <div className="space-y-1.5">
              <Label>Type</Label>
              <select value={f.type ?? 'CONTINUOUS_ASSESSMENT'} onChange={(e) => setF((p) => ({ ...p, type: e.target.value }))} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm">
                {(Object.keys(TYPE_LABEL) as ExamType[]).map((t) => (
                  <option key={t} value={t}>
                    {TYPE_LABEL[t]}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Course</Label>
              <select value={f.courseId ?? ''} onChange={(e) => setF((p) => ({ ...p, courseId: e.target.value }))} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm">
                <option value="">Select course…</option>
                {(courses.data ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Semester</Label>
              <select value={f.semesterId ?? ''} onChange={(e) => setF((p) => ({ ...p, semesterId: e.target.value }))} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm">
                <option value="">Select semester…</option>
                {(semesters.data ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Weight (%)</Label>
              <Input value={f.weight ?? ''} onChange={(e) => setF((p) => ({ ...p, weight: e.target.value }))} placeholder="20" />
            </div>
            <div className="space-y-1.5">
              <Label>Max marks</Label>
              <Input value={f.maxMarks ?? '100'} onChange={(e) => setF((p) => ({ ...p, maxMarks: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label>Date</Label>
              <Input type="date" value={f.date ?? ''} onChange={(e) => setF((p) => ({ ...p, date: e.target.value }))} />
            </div>
            <div className="flex items-end">
              <Button onClick={() => create.mutate()} disabled={create.isPending || !f.title || !f.courseId}>
                {create.isPending ? 'Saving…' : 'Create exam'}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileStack className="h-5 w-5" /> Exams
          </CardTitle>
          <CardDescription>{isLoading ? 'Loading…' : `${data?.total ?? 0} exams`}</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              {[...Array(6)].map((_, i) => (
                <Skeleton key={i} className="h-12" />
              ))}
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Title</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Course</TableHead>
                  <TableHead>Weight</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Marks</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(data?.data ?? []).map((e) => (
                  <TableRow key={e.id}>
                    <TableCell>
                      <Link href={`/exams/marks?examId=${e.id}`} className="font-medium hover:underline">
                        {e.title}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <Badge variant={TYPE_COLOR[e.type]}>{TYPE_LABEL[e.type]}</Badge>
                    </TableCell>
                    <TableCell>
                      {e.course ? (
                        <div>
                          <div className="font-medium">{e.course.code}</div>
                          <div className="text-xs text-muted-foreground">{e.course.title}</div>
                        </div>
                      ) : (
                        '—'
                      )}
                    </TableCell>
                    <TableCell>{e.weightPct != null ? `${e.weightPct}%` : '—'}</TableCell>
                    <TableCell>{e.date ? new Date(e.date).toLocaleDateString() : '—'}</TableCell>
                    <TableCell>
                      <Badge variant={e.status === 'COMPLETED' ? 'default' : 'secondary'}>{STATUS_LABEL[e.status]}</Badge>
                    </TableCell>
                    <TableCell>
                      {e._count ? (
                        <Link href={`/exams/marks?examId=${e.id}`} className="inline-flex items-center gap-1 text-sm hover:underline">
                          <ListChecks className="h-4 w-4" /> {e._count.marks || 0}
                        </Link>
                      ) : (
                        '—'
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        {e.status !== 'COMPLETED' ? (
                          <Button variant="outline" size="sm" onClick={() => advance.mutate(e)} disabled={advance.isPending}>
                            {STATUS_LABEL[e.status === 'DRAFT' ? 'SCHEDULED' : e.status === 'SCHEDULED' ? 'IN_PROGRESS' : 'COMPLETED']}
                          </Button>
                        ) : null}
                        <Button variant="ghost" size="sm" className="text-destructive" onClick={() => remove.mutate(e.id)} disabled={remove.isPending}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}