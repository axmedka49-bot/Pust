'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams } from 'next/navigation';
import { Check, Download, FileText, ListChecks, Eye, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  getAssignmentSubmissions,
  gradeAssignmentSubmission,
  reopenAssignmentSubmission,
  downloadAssignmentFile,
  GradingRosterRow,
  GradingQuestion,
} from '@/lib/lecturer-api';
import { PageHeading } from '@/components/page-heading';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

const STATUS_META: Record<string, { label: string; variant: 'default' | 'secondary' | 'outline' | 'destructive' }> = {
  NOT_SUBMITTED: { label: 'Not submitted', variant: 'secondary' },
  SUBMITTED: { label: 'Submitted', variant: 'outline' },
  LATE: { label: 'Late', variant: 'destructive' },
  GRADED: { label: 'Graded', variant: 'default' },
};

function mcqScore(row: GradingRosterRow) {
  const earned = row.answers.filter((a) => a.isCorrect).reduce((acc, a) => acc + (a.points || 1), 0);
  const total = row.answers.reduce((acc, a) => acc + (a.points || 1), 0);
  return { earned, total };
}

export default function AssignmentDetailPage() {
  const params = useParams<{ id: string }>();
  const qc = useQueryClient();
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['lecturer-submissions', params.id],
    queryFn: () => getAssignmentSubmissions(params.id),
  });

  const [reviewing, setReviewing] = useState<GradingRosterRow | null>(null);
  const [filter, setFilter] = useState('');

  const grade = useMutation({
    mutationFn: ({ row, grade, feedback }: { row: GradingRosterRow; grade?: number; feedback?: string }) =>
      gradeAssignmentSubmission(params.id, row.id!, { grade, feedback }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['lecturer-submissions', params.id] });
      qc.invalidateQueries({ queryKey: ['lecturer-assignments'] });
      setReviewing(null);
      toast.success('Grade saved');
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const reopen = useMutation({
    mutationFn: (submissionId: string) => reopenAssignmentSubmission(params.id, submissionId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['lecturer-submissions', params.id] });
      qc.invalidateQueries({ queryKey: ['lecturer-assignments'] });
      setReviewing(null);
      toast.success('Submission re-opened — the student can now submit again');
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const isMcq = data?.assignment.type === 'MCQ';
  const roster = (data?.roster ?? []).filter((r) => !filter || r.status === filter);
  const max = data?.assignment.maxMarks ?? 100;
  const total = data?.roster.length ?? 0;

  return (
    <div className="space-y-6">
      <PageHeading
        title={data?.assignment.title ?? 'Assignment'}
        description={
          data?.assignment.title === undefined
            ? 'Loading…'
            : `max ${max} marks · ${isMcq ? 'multiple choice' : 'direct answers / documents'}`
        }
        backHref="/lecturer/assignments"
        backLabel="Assignments"
      />

      {isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : isError ? (
        <p className="text-sm text-destructive">Failed to load submissions. {(error as Error).message}</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">{data!.submittedCount} submitted</Badge>
            <Badge variant="default">{data!.gradedCount} graded</Badge>
            <Badge variant="outline">{total - data!.submittedCount} not submitted</Badge>
            <div className="flex-1" />
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="h-9 rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="">All students</option>
              <option value="NOT_SUBMITTED">Not submitted</option>
              <option value="SUBMITTED">Submitted</option>
              <option value="LATE">Late</option>
              <option value="GRADED">Graded</option>
            </select>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                {isMcq ? <ListChecks className="h-5 w-5" /> : <FileText className="h-5 w-5" />}
                Student roster
              </CardTitle>
              <CardDescription>
                Click a student to open their submission, review the answers and mark them.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Student</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Submitted</TableHead>
                    <TableHead>Grade</TableHead>
                    <TableHead>Feedback</TableHead>
                    <TableHead className="w-28">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {roster.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                        No students match this filter.
                      </TableCell>
                    </TableRow>
                  ) : (
                    roster.map((row) => (
                      <TableRow key={row.studentProfileId} className={row.status === 'NOT_SUBMITTED' ? 'opacity-70' : ''}>
                        <TableCell>
                          <div className="font-medium">{row.name}</div>
                          <div className="text-xs text-muted-foreground">{row.studentId}</div>
                        </TableCell>
                        <TableCell>
                          <Badge variant={STATUS_META[row.status]?.variant ?? 'outline'}>
                            {STATUS_META[row.status]?.label ?? row.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs">
                          {row.submittedAt ? new Date(row.submittedAt).toLocaleString() : '—'}
                        </TableCell>
                        <TableCell className="text-sm">
                          {row.grade != null ? (
                            <span className="font-medium">
                              {row.grade}/{max}
                            </span>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="max-w-56">
                          {row.feedback ? (
                            <span className="truncate text-xs text-muted-foreground">{row.feedback}</span>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <Button size="sm" variant="outline" onClick={() => setReviewing(row)}>
                            <Eye className="mr-1 h-4 w-4" />
                            {row.status === 'NOT_SUBMITTED' ? 'View' : 'Review'}
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {reviewing && (
            <ReviewModal
              key={reviewing.studentProfileId}
              row={reviewing}
              max={max}
              isMcq={!!isMcq}
              questions={data!.questions}
              onClose={() => setReviewing(null)}
              onSubmit={(payload) =>
                grade.mutate({
                  row: reviewing,
                  grade: payload.grade,
                  feedback: payload.feedback,
                })
              }
              onReopen={() => {
                const ok = window.confirm(
                  'Re-open this submission so the student can submit again? Their current answers and grade will be cleared.',
                );
                if (ok && reviewing.id) reopen.mutate(reviewing.id);
              }}
              submitting={grade.isPending}
              reopening={reopen.isPending}
            />
          )}
        </>
      )}
    </div>
  );
}

interface ReviewSubmit {
  grade?: number;
  feedback?: string;
}

function ReviewModal({
  row,
  max,
  isMcq,
  questions,
  onClose,
  onSubmit,
  onReopen,
  submitting,
  reopening,
}: {
  row: GradingRosterRow;
  max: number;
  isMcq: boolean;
  questions: GradingQuestion[];
  onClose: () => void;
  onSubmit: (payload: ReviewSubmit) => void;
  onReopen: () => void;
  submitting: boolean;
  reopening: boolean;
}) {
  const finished = row.status !== 'NOT_SUBMITTED';
  const [gradeInput, setGradeInput] = useState(row.grade != null ? String(row.grade) : '');
  const [feedback, setFeedback] = useState(row.feedback ?? '');
  const score = isMcq ? mcqScore(row) : null;

  const download = (url: string, name: string | null) =>
    downloadAssignmentFile(url, name ?? 'assignment-file').catch((e: Error) => toast.error(e.message));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div
        className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border bg-background shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b p-5">
          <div>
            <h2 className="text-lg font-semibold">{row.name}</h2>
            <div className="mt-0.5 flex items-center gap-2">
              <span className="font-mono text-xs text-muted-foreground">{row.studentId}</span>
              <Badge variant={STATUS_META[row.status]?.variant ?? 'outline'}>
                {STATUS_META[row.status]?.label ?? row.status}
              </Badge>
            </div>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close">
            <X className="h-5 w-5" />
          </Button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {!finished ? (
            <p className="rounded-md border border-dashed bg-muted/30 p-4 text-sm text-muted-foreground">
              This student has not submitted anything yet.
            </p>
          ) : (
            <>
              {isMcq ? (
                <div className="space-y-4">
                  {questions.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No questions on this assignment.</p>
                  ) : (
                    questions.map((q) => {
                      const ans = row.answers.find((a) => a.questionId === q.id);
                      return (
                        <div key={q.id} className="rounded-lg border p-4">
                          <div className="flex items-start justify-between gap-3">
                            <p className="text-sm font-medium">{q.prompt}</p>
                            <Badge variant={ans?.isCorrect ? 'default' : 'secondary'}>
                              {ans?.isCorrect ? q.points : 0} / {q.points}
                            </Badge>
                          </div>
                          <ul className="mt-3 space-y-1.5">
                            {q.options.map((o) => {
                              const chosen = ans?.optionId === o.id;
                              const correct = o.isCorrect;
                              return (
                                <li
                                  key={o.id}
                                  className={[
                                    'rounded-md border px-3 py-2 text-sm',
                                    chosen && correct
                                      ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                                      : chosen
                                        ? 'border-red-500 bg-red-50 text-red-800'
                                        : correct
                                          ? 'border-emerald-200 bg-emerald-50/60 text-emerald-700'
                                          : 'border-input',
                                  ].join(' ')}
                                >
                                  <span className="flex items-center justify-between gap-2">
                                    <span>{o.text}</span>
                                    <span className="shrink-0 text-xs font-medium">
                                      {chosen ? (correct ? '✓ Chosen' : '✗ Chosen') : correct ? 'Correct answer' : ''}
                                    </span>
                                  </span>
                                </li>
                              );
                            })}
                          </ul>
                          {!ans && <p className="mt-2 text-xs text-muted-foreground">Not answered.</p>}
                        </div>
                      );
                    })
                  )}
                  {score && score.total > 0 && (
                    <div className="rounded-md bg-primary/5 px-4 py-3 text-sm">
                      Auto score: <span className="font-semibold">{score.earned}</span>/{score.total} points →
                      <span className="font-semibold"> {row.grade ?? '—'}</span>/{max} marks
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  {row.answers.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No written answers.</p>
                  ) : (
                    row.answers.map((a) => (
                      <div key={a.questionId} className="rounded-lg border p-4">
                        <p className="text-sm font-medium">{a.prompt}</p>
                        <p className="mt-2 whitespace-pre-wrap rounded-md bg-muted/40 p-3 text-sm">
                          {a.textAnswer || <span className="text-muted-foreground">No answer.</span>}
                        </p>
                      </div>
                    ))
                  )}
                  {row.content ? (
                    <div className="rounded-lg border p-4">
                      <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">General note</p>
                      <p className="mt-2 whitespace-pre-wrap text-sm">{row.content}</p>
                    </div>
                  ) : null}
                  {row.url ? (
                    <div>
                      <Button variant="outline" size="sm" onClick={() => download(row.url!, row.fileName)}>
                        <Download className="mr-1.5 h-4 w-4" />
                        {row.fileName ?? 'Download attachment'}
                      </Button>
                    </div>
                  ) : null}
                </div>
              )}
            </>
          )}
        </div>

        <div className="border-t p-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Marks (max {max})</label>
              <input
                type="number"
                min={0}
                max={max}
                disabled={!finished}
                value={gradeInput}
                onChange={(e) => setGradeInput(e.target.value)}
                placeholder="—"
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm disabled:opacity-50"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Feedback</label>
              <input
                type="text"
                disabled={!finished}
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                placeholder="Feedback…"
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm disabled:opacity-50"
              />
            </div>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            {finished ? (
              <Button
                variant="destructive"
                onClick={onReopen}
                disabled={!row.id || submitting || reopening}
                title="Clear this submission and let the student submit again"
              >
                {reopening ? 'Re-opening…' : 'Re-open for resubmission'}
              </Button>
            ) : null}
            <Button variant="outline" onClick={onClose} disabled={submitting || reopening}>
              Close
            </Button>
            <Button
              disabled={!finished || !row.id || submitting || reopening}
              onClick={() =>
                onSubmit({
                  grade: gradeInput !== '' ? Number(gradeInput) : undefined,
                  feedback: feedback !== '' ? feedback : undefined,
                })
              }
            >
              <Check className="mr-1 h-4 w-4" />
              {submitting ? 'Saving…' : 'Save grade'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
