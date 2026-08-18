'use client';

import { Suspense, useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { ListChecks, Save } from 'lucide-react';
import { listExams, examRoster, enterMarks, type RosterStudent } from '@/lib/exams-api';
import { PageHeading } from '@/components/page-heading';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';

export default function MarksEntryPage() {
  return (
    <Suspense fallback={<Skeleton className="h-10 w-full" />}>
      <MarksEntryInner />
    </Suspense>
  );
}

function MarksEntryInner() {
  const qc = useQueryClient();
  const router = useRouter();
  const params = useSearchParams();
  const examId = params.get('examId');

  const exams = useQuery({ queryKey: ['exams-list'], queryFn: () => listExams() });
  const activeExamId = examId ?? exams.data?.data[0]?.id ?? '';

  const roster = useQuery({ queryKey: ['exam-roster', activeExamId], queryFn: () => examRoster(activeExamId), enabled: Boolean(activeExamId) });
  const [marks, setMarks] = useState<Record<string, number>>({});
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (roster.data) {
      const next: Record<string, number> = {};
      for (const s of roster.data.roster) {
        next[s.studentProfileId] = s.mark ?? 0;
      }
      setMarks(next);
    }
  }, [roster.data]);

  const save = useMutation({
    mutationFn: () =>
      enterMarks(
        activeExamId,
        Object.entries(marks).map(([studentProfileId, score]) => ({ studentProfileId, score: Number(score) || 0 })),
      ),
    onSuccess: () => {
      setFeedback('Marks saved.');
      qc.invalidateQueries({ queryKey: ['exam-roster', activeExamId] });
      qc.invalidateQueries({ queryKey: ['exams-list'] });
    },
    onError: (e) => setFeedback((e as Error).message),
  });

  const maxMarks = roster.data?.exam.maxMarks ?? 100;

  return (
    <div className="space-y-6">
      <PageHeading
        title="Mark Entry"
        description="Enter scores for one exam at a time. Marks are saved per enrolled student."
        backHref="/exams"
        backLabel="Examinations"
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ListChecks className="h-5 w-5" /> Select exam
          </CardTitle>
          <CardDescription>Pick an exam to enter marks against its roster.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {(exams.data?.data ?? []).map((e) => (
              <Button
                key={e.id}
                variant={e.id === activeExamId ? 'default' : 'outline'}
                className="justify-start"
                onClick={() => {
                  router.replace(`/exams/marks?examId=${e.id}`);
                  setFeedback(null);
                }}
              >
                <span className="truncate text-left">
                  {e.course?.code ?? ''} · {e.title.replace(`${e.course?.code ?? ''} `, '')}
                </span>
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      {feedback ? <div className="rounded-md border border-primary/40 bg-primary/5 px-4 py-3 text-sm text-primary">{feedback}</div> : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ListChecks className="h-5 w-5" /> {roster.data?.exam.title ?? 'Roster'}
          </CardTitle>
          <CardDescription>
            {roster.data ? `${roster.data.roster.length} students · out of ${maxMarks} max marks` : 'Loading…'}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {roster.isLoading || !activeExamId ? (
            <div className="space-y-2">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-12" />
              ))}
            </div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Student</TableHead>
                    <TableHead>Student ID</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="w-40">Score</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(roster.data?.roster ?? []).map((s: RosterStudent) => (
                    <TableRow key={s.studentProfileId}>
                      <TableCell className="font-medium">{s.name}</TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">{s.studentId}</TableCell>
                      <TableCell>
                        {s.mark == null ? <Badge variant="outline">Not entered</Badge> : <Badge variant="secondary">Entered</Badge>}
                      </TableCell>
                      <TableCell>
                        <Input
                          type="number"
                          min={0}
                          max={maxMarks}
                          value={marks[s.studentProfileId] ?? ''}
                          placeholder="0"
                          onChange={(e) => setMarks((prev) => ({ ...prev, [s.studentProfileId]: Number(e.target.value) || 0 }))}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <div className="flex items-center justify-end gap-2">
                <Button onClick={() => save.mutate()} disabled={save.isPending || !activeExamId}>
                  {save.isPending ? 'Saving…' : (<><Save className="mr-2 h-4 w-4" /> Save marks</>)}
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}