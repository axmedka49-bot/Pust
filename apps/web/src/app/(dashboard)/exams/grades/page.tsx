'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileSpreadsheet, Calculator, Send, CheckCheck, RotateCcw } from 'lucide-react';
import { listGrades, computeGrades, submitGrades, approveGrades, publishGrades, type GradeRow } from '@/lib/exams-api';
import { assetList } from '@/lib/academics';
import { PageHeading } from '@/components/page-heading';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

const STATUS_META: Record<string, { label: string; variant: 'default' | 'secondary' | 'outline' | 'destructive' }> = {
  DRAFT: { label: 'Draft', variant: 'secondary' },
  PENDING_APPROVAL: { label: 'Pending approval', variant: 'outline' },
  APPROVED: { label: 'Approved', variant: 'default' },
  PUBLISHED: { label: 'Published', variant: 'default' },
};

export default function GradesPage() {
  const qc = useQueryClient();
  const courses = useQuery({ queryKey: ['academics-refs-courses'], queryFn: () => assetList('courses') });

  const [filter, setFilter] = useState<Record<string, string>>({});
  const { data, isLoading } = useQuery({
    queryKey: ['exams-grades', filter],
    queryFn: () => listGrades({ courseId: filter.courseId || undefined, semesterId: filter.semesterId || undefined, status: (filter.status as never) || undefined }),
  });
  const [feedback, setFeedback] = useState<string | null>(null);

  const refresh = () => qc.invalidateQueries({ queryKey: ['exams-grades'] });
  const show = (msg: string) => setFeedback(msg);

  const compute = useMutation({
    mutationFn: () => computeGrades({ courseId: filter.courseId || undefined, semesterId: filter.semesterId || undefined }),
    onSuccess: (r: unknown) => {
      const res = r as { computed?: number };
      show(`Grades computed for ${res.computed ?? 0} grade rows.`);
      refresh();
    },
    onError: (e) => show((e as Error).message),
  });

  const submit = useMutation({
    mutationFn: () => submitGrades({}),
    onSuccess: (r: unknown) => {
      const res = r as { updated?: number };
      show(`Sent ${res.updated ?? 0} grade rows for approval.`);
      refresh();
    },
    onError: (e) => show((e as Error).message),
  });

  const approve = useMutation({
    mutationFn: () => approveGrades({}),
    onSuccess: (r: unknown) => {
      const res = r as { updated?: number };
      show(`Approved ${res.updated ?? 0} grade rows.`);
      refresh();
    },
    onError: (e) => show((e as Error).message),
  });

  const publish = useMutation({
    mutationFn: () => publishGrades({}),
    onSuccess: (r: unknown) => {
      const res = r as { updated?: number };
      show(`Published ${res.updated ?? 0} grade rows.`);
      refresh();
    },
    onError: (e) => show((e as Error).message),
  });

  const rows = (data as GradeRow[] | undefined) ?? [];
  const countBy = (s: string) => rows.filter((r: GradeRow) => r.status === s).length;

  return (
    <div className="space-y-6">
      <PageHeading
        title="Grades"
        description="Compute totals from exam marks, then submit, approve and publish to results."
        backHref="/exams"
        backLabel="Examinations"
      />

      {feedback ? <div className="rounded-md border border-primary/40 bg-primary/5 px-4 py-3 text-sm text-primary">{feedback}</div> : null}

      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">Course</span>
          <select
            value={filter.courseId ?? ''}
            onChange={(e) => setFilter((p) => ({ ...p, courseId: e.target.value }))}
            className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="">All courses</option>
            {(courses.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">Status</span>
          <select
            value={filter.status ?? ''}
            onChange={(e) => setFilter((p) => ({ ...p, status: e.target.value }))}
            className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="">All statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="PENDING_APPROVAL">Pending approval</option>
            <option value="APPROVED">Approved</option>
            <option value="PUBLISHED">Published</option>
          </select>
        </div>
        <Button variant="outline" onClick={() => setFilter({})}>
          <RotateCcw className="mr-2 h-4 w-4" /> Reset
        </Button>
        <div className="flex-1" />
        <Button onClick={() => compute.mutate()} disabled={compute.isPending}>
          {compute.isPending ? 'Computing…' : (<><Calculator className="mr-2 h-4 w-4" /> Compute grades</>)}
        </Button>
        <Button variant="secondary" onClick={() => submit.mutate()} disabled={submit.isPending || countBy('DRAFT') === 0}>
          {submit.isPending ? 'Submitting…' : (<><Send className="mr-2 h-4 w-4" /> Submit for approval</>)}
        </Button>
        <Button variant="secondary" onClick={() => approve.mutate()} disabled={approve.isPending || countBy('PENDING_APPROVAL') === 0}>
          {approve.isPending ? 'Approving…' : 'Approve'}
        </Button>
        <Button variant="default" onClick={() => publish.mutate()} disabled={publish.isPending || countBy('APPROVED') === 0}>
          {publish.isPending ? 'Publishing…' : (<><CheckCheck className="mr-2 h-4 w-4" /> Publish results</>)}
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5" /> Assessment grades
          </CardTitle>
          <CardDescription>{isLoading ? 'Loading…' : `${rows.length} grade rows`}</CardDescription>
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
                  <TableHead>Student</TableHead>
                  <TableHead>Course</TableHead>
                  <TableHead>CA</TableHead>
                  <TableHead>Mid</TableHead>
                  <TableHead>Final</TableHead>
                  <TableHead>Total</TableHead>
                  <TableHead>Grade</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="py-8 text-center text-muted-foreground">
                      No grade rows. Run 'Compute grades' once exams are completed, or adjust the filter.
                    </TableCell>
                  </TableRow>
                ) : (
                  rows.map((r: GradeRow) => (
                    <TableRow key={r.id + r.studentProfileId}>
                      <TableCell className="font-medium">
                        {r.studentProfile.user.firstName} {r.studentProfile.user.lastName}
                      </TableCell>
                      <TableCell>
                        {r.course.code}
                        <div className="text-xs text-muted-foreground">{r.semesterName ?? ''}</div>
                      </TableCell>
                      <TableCell>{r.continuousScore}</TableCell>
                      <TableCell>{r.midtermScore}</TableCell>
                      <TableCell>{r.finalScore}</TableCell>
                      <TableCell className="font-semibold">{r.total}</TableCell>
                      <TableCell>
                        <Badge variant={r.total >= 50 ? 'default' : 'destructive'}>{r.grade ?? '—'}</Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={STATUS_META[r.status]?.variant ?? 'outline'}>{STATUS_META[r.status]?.label ?? r.status}</Badge>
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