'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams } from 'next/navigation';
import { CheckCircle2, Clock, Download, FileText, ListChecks, Lock, Paperclip, Send } from 'lucide-react';
import { toast } from 'sonner';
import { getAssignmentDetail, submitAssignment, AssignmentDetail } from '@/lib/student-portal-api';
import { PageHeading } from '@/components/page-heading';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';

const ACCESS_KEY = 'erp_access';

function downloadAssignmentFile(url: string, fileName: string) {
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem(ACCESS_KEY) : null;
  return fetch(`${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000'}${url}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
    .then((res) => {
      if (!res.ok) throw new Error(`Could not download file (${res.status})`);
      return res.blob();
    })
    .then((blob) => {
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = fileName || 'assignment-file';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objectUrl);
    });
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function StudentAssignmentTakePage() {
  const params = useParams<{ id: string }>();
  const validId = typeof params.id === 'string' && UUID_RE.test(params.id);
  const qc = useQueryClient();
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['my-assignment', params.id],
    queryFn: () => getAssignmentDetail(params.id),
    enabled: validId,
    retry: false,
  });

  const [textAnswers, setTextAnswers] = useState<Record<string, string>>({});
  const [mcqAnswers, setMcqAnswers] = useState<Record<string, string>>({});
  const [content, setContent] = useState('');
  const [file, setFile] = useState<File | null>(null);

  const submit = useMutation({
    mutationFn: () => {
      const isMcq = data?.type === 'MCQ';
      const answers = isMcq
        ? (data?.questions ?? [])
            .map((q) => (mcqAnswers[q.id] ? { questionId: q.id, optionId: mcqAnswers[q.id] } : null))
            .filter((a): a is { questionId: string; optionId: string } => a !== null)
        : (data?.questions ?? [])
            .map((q) => (textAnswers[q.id]?.trim() ? { questionId: q.id, text: textAnswers[q.id] } : null))
            .filter((a): a is { questionId: string; text: string } => a !== null);
      return submitAssignment(params.id, content, file, answers);
    },
    onSuccess: () => {
      toast.success(data?.type === 'MCQ' ? 'Quiz submitted — auto-marked for the lecturer to review' : 'Assignment submitted');
      setContent('');
      setFile(null);
      qc.invalidateQueries({ queryKey: ['my-assignment', params.id] });
      qc.invalidateQueries({ queryKey: ['my-assignments'] });
    },
    onError: (e) => toast.error((e as Error).message),
  });

  if (!validId) {
    return (
      <p className="text-sm text-destructive">
        This assignment link is invalid. Please go back to the assignments list and try again.
      </p>
    );
  }
  if (isLoading) return <Skeleton className="h-64 w-full" />;
  if (isError) return <p className="text-sm text-destructive">Failed to load assignment. {(error as Error).message}</p>;
  if (!data) return null;

  const isMcq = data.type === 'MCQ';
  const submitted = !!data.submission && data.submission.status !== 'NOT_SUBMITTED';
  const reopened = !!data.submission?.reopenedAt && !data.submission?.submittedAt;
  const closed = data.deadlineStatus === 'CLOSED' && !reopened;
  const graded = data.submission?.status === 'GRADED';
  const hasSomething = isMcq
    ? (data.questions.length > 0 && Object.keys(mcqAnswers).length === data.questions.length)
    : (content.trim() !== '' || !!file || data.questions.some((q) => textAnswers[q.id]?.trim()));

  return (
    <div className="space-y-6">
      <PageHeading
        title={data.title}
        description={`${data.course.code} · ${data.course.title} · max ${data.maxMarks} marks`}
        backHref="/student/assignments"
        backLabel="Assignments"
      />

      <div className="flex flex-wrap items-center gap-2">
        {isMcq ? (
          <Badge variant="outline" className="gap-1"><ListChecks className="h-3 w-3" /> Multiple choice</Badge>
        ) : (
          <Badge variant="outline" className="gap-1"><FileText className="h-3 w-3" /> Direct answers / document</Badge>
        )}
        <Badge variant="outline" className="gap-1"><Clock className="h-3 w-3" /> Due {new Date(data.dueAt).toLocaleString()}</Badge>
        {graded && data.submission ? (
          <Badge className="gap-1"><CheckCircle2 className="h-3 w-3" /> Grade: {data.submission.grade}/{data.maxMarks}</Badge>
        ) : submitted ? (
          <Badge variant="secondary">Submitted — closed for changes</Badge>
        ) : reopened ? (
          <Badge variant="outline" className="gap-1"><CheckCircle2 className="h-3 w-3" /> Re-opened for resubmission</Badge>
        ) : closed ? (
          <Badge variant="destructive"><Lock className="mr-1 h-3 w-3" /> Closed</Badge>
        ) : null}
      </div>

      {data.description ? (
        <Card>
          <CardContent className="pt-4">
            <p className="whitespace-pre-wrap text-sm text-muted-foreground">{data.description}</p>
          </CardContent>
        </Card>
      ) : null}

      {submitted && data.submission?.feedback ? (
        <Card className="border-emerald-200 bg-emerald-50/50">
          <CardContent className="pt-4">
            <p className="text-sm">
              <span className="font-medium">Lecturer feedback:</span> {data.submission.feedback}
            </p>
          </CardContent>
        </Card>
      ) : null}

      {submitted ? (
        <SubmissionView data={data} />
      ) : closed ? (
        <Card>
          <CardContent className="pt-4">
            <p className="py-6 text-center text-sm text-muted-foreground">
              The submission deadline has passed and late submissions are not allowed. Please contact your lecturer if
              you need it re-opened.
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{isMcq ? 'Questions' : 'Your answers'}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {data.questions.length === 0 ? (
              isMcq ? (
                <p className="text-sm text-muted-foreground">This quiz has no questions yet.</p>
              ) : (
                <p className="text-sm text-muted-foreground">
                  No direct questions — type your answer below and/or attach a document.
                </p>
              )
            ) : (
              data.questions.map((q, i) => (
                <div key={q.id} className="space-y-2">
                  <p className="text-sm font-medium">
                    {i + 1}. {q.prompt} <span className="text-xs font-normal text-muted-foreground">({q.points} pt)</span>
                  </p>
                  {isMcq ? (
                    <div className="space-y-1.5">
                      {q.options.map((o) => (
                        <label
                          key={o.id}
                          className="flex cursor-pointer items-center gap-2 rounded-md border border-input px-3 py-2 text-sm hover:bg-accent"
                        >
                          <input
                            type="radio"
                            name={q.id}
                            checked={mcqAnswers[q.id] === o.id}
                            onChange={() => setMcqAnswers((p) => ({ ...p, [q.id]: o.id }))}
                            className="h-4 w-4"
                          />
                          {o.text}
                        </label>
                      ))}
                    </div>
                  ) : (
                    <Textarea
                      rows={3}
                      placeholder={`Write your answer for question ${i + 1}…`}
                      value={textAnswers[q.id] ?? ''}
                      onChange={(e) => setTextAnswers((p) => ({ ...p, [q.id]: e.target.value }))}
                    />
                  )}
                </div>
              ))
            )}

            {!isMcq ? (
              <div className="space-y-2 border-t pt-3">
                <Textarea
                  rows={3}
                  placeholder="Any extra notes or your overall answer…"
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                />
                <div className="flex items-center gap-2">
                  <label className="flex cursor-pointer items-center gap-2 rounded-md border border-input px-3 py-2 text-sm text-muted-foreground hover:bg-accent">
                    <Paperclip className="h-4 w-4" />
                    <span className="max-w-[200px] truncate">{file ? file.name : 'Attach a document'}</span>
                    <input
                      type="file"
                      className="hidden"
                      onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                    />
                  </label>
                  {file && (
                    <Button size="sm" variant="ghost" onClick={() => setFile(null)} disabled={submit.isPending}>
                      Remove
                    </Button>
                  )}
                </div>
              </div>
            ) : null}

            <div className="flex items-center gap-2 border-t pt-3">
              <Button
                disabled={!hasSomething || submit.isPending}
                onClick={() => submit.mutate()}
              >
                {submit.isPending ? 'Submitting…' : (<><Send className="mr-1.5 h-4 w-4" /> Submit once</>)}
              </Button>
              <span className="text-xs text-muted-foreground">
                You can only submit this assignment once.
              </span>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function SubmissionView({ data }: { data: AssignmentDetail }) {
  const sub = data.submission;
  const answers = sub?.answers ?? [];
  const isMcq = data.type === 'MCQ';

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Your submission</CardTitle>
        {sub?.submittedAt ? (
          <p className="text-xs text-muted-foreground">
            Submitted {new Date(sub.submittedAt).toLocaleString()}
            {sub.status === 'LATE' ? ' (late)' : ''}
          </p>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-4">
        {isMcq ? (
          data.questions.map((q) => {
            const ans = answers.find((a) => a.questionId === q.id);
            return (
              <div key={q.id} className="rounded-lg border p-4">
                <p className="text-sm font-medium">{q.prompt}</p>
                <p className="mt-2 text-sm">
                  {ans?.optionText ? (
                    <span className="inline-flex rounded-md bg-muted/40 px-3 py-1.5">{ans.optionText}</span>
                  ) : (
                    <span className="text-muted-foreground">No answer recorded.</span>
                  )}
                </p>
              </div>
            );
          })
        ) : (
          <>
            {data.questions.map((q) => {
              const ans = answers.find((a) => a.questionId === q.id);
              return (
                <div key={q.id} className="rounded-lg border p-4">
                  <p className="text-sm font-medium">{q.prompt}</p>
                  <p className="mt-2 whitespace-pre-wrap rounded-md bg-muted/40 p-3 text-sm">
                    {ans?.textAnswer || <span className="text-muted-foreground">No answer.</span>}
                  </p>
                </div>
              );
            })}
            {data.questions.length === 0 && !sub?.content && !sub?.url ? (
              <p className="text-sm text-muted-foreground">No written answers.</p>
            ) : null}
            {sub?.content ? (
              <div className="rounded-lg border p-4">
                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">General note</p>
                <p className="mt-2 whitespace-pre-wrap text-sm">{sub.content}</p>
              </div>
            ) : null}
            {sub?.url ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  downloadAssignmentFile(sub.url!, sub.fileName ?? 'assignment-file').catch((e: Error) =>
                    toast.error(e.message),
                  )
                }
              >
                <Download className="mr-1.5 h-4 w-4" />
                {sub.fileName ?? 'Download attachment'}
              </Button>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}