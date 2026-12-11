'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ConfirmDialog, type Confirmation } from '@/components/data/confirm-dialog';
import { EmptyState, ErrorState, LoadingState } from '@/components/data/states';
import { FormDialog } from '@/components/data/form-dialog';
import { ResultChanges, type ResultChange } from '@/components/exams/result-changes';
import type { Field, Row } from '@/lib/academics';

type Part = 'assessment' | 'midterm' | 'final';

interface Sheet {
  course: { id: string; code: string; title: string };
  semester: { id: string; name: string };
  components: { key: Part; label: string; max: number; date: string | null }[];
  rows: {
    studentProfileId: string;
    studentId: string;
    name: string;
    scores: Record<Part, number | null>;
    total: number | null;
    grade: string | null;
    status: string | null;
    locked: boolean;
    resultId: string | null;
    pendingChange: boolean;
    supplementary: boolean;
    failed: boolean;
  }[];
  changes: ResultChange[];
}

interface ChangeForm {
  kind: ResultChange['kind'];
  resultId: string;
  title: string;
  fields: Field[];
  record: Row & { id: string };
}

const STATUS: Record<string, string> = {
  DRAFT: 'Draft',
  PENDING_APPROVAL: 'Waiting for approval',
  APPROVED: 'Approved',
  PUBLISHED: 'Published',
};

const URL = '/api/v1/exams/sheets';

export function MarkSheet({ courseId, semesterId, onBack }: { courseId: string; semesterId: string; onBack: () => void }) {
  const qc = useQueryClient();
  // Only what has been typed; everything else shows the stored mark.
  const [edits, setEdits] = useState<Record<string, Partial<Record<Part, string>>>>({});
  const [dates, setDates] = useState<{ midterm?: string; final?: string }>({});
  const [confirm, setConfirm] = useState<Confirmation | null>(null);
  const [change, setChange] = useState<ChangeForm | null>(null);

  const query = useQuery({
    queryKey: ['mark-sheet', courseId, semesterId],
    queryFn: () => api<Sheet>(`${URL}/${courseId}?semesterId=${semesterId}`),
  });
  useEffect(() => {
    setEdits({});
    setDates({});
  }, [courseId, semesterId]);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['mark-sheet', courseId, semesterId] });
    qc.invalidateQueries({ queryKey: ['mark-subjects'] });
  };

  const save = useMutation({
    mutationFn: () => {
      // The dates travel with the marks, so a date-only change sends every row unchanged.
      const changed = Object.keys(edits).length ? Object.keys(edits) : query.data!.rows.filter((r) => !r.locked).map((r) => r.studentProfileId);
      const marks = changed.map((studentProfileId) => ({
        studentProfileId,
        ...Object.fromEntries(
          Object.entries(edits[studentProfileId] ?? {}).map(([k, v]) => [k, v === '' ? null : Number(v)]),
        ),
      }));
      return api(`${URL}/${courseId}`, {
        method: 'PUT',
        body: { semesterId, marks, midtermDate: dates.midterm, finalDate: dates.final },
      });
    },
    onSuccess: () => {
      toast.success('Marks saved');
      setEdits({});
      setDates({});
      refresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const advance = useMutation({
    mutationFn: (action: string) => api(`${URL}/${courseId}/${action}?semesterId=${semesterId}`, { method: 'POST' }),
    onSuccess: () => {
      toast.success('Done');
      refresh();
    },
    onError: (e: Error) => toast.error(e.message),
    onSettled: () => setConfirm(null),
  });

  const requestChange = useMutation({
    mutationFn: ({ form, values }: { form: ChangeForm; values: Row }) => {
      const parts = form.kind === 'CORRECTION' ? (['assessment', 'midterm', 'final'] as const) : (['final'] as const);
      return api(`${URL}/${courseId}/changes`, {
        method: 'POST',
        body: {
          resultId: form.resultId,
          kind: form.kind,
          reason: values.reason,
          examDate: values.examDate || undefined,
          ...Object.fromEntries(parts.map((p) => [p, Number(values[p])])),
        },
      });
    },
    onSuccess: () => {
      toast.success('Sent for approval');
      setChange(null);
      refresh();
    },
  });

  const decide = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: string }) =>
      api<{ status: string; changed: boolean }>(`${URL}/changes/${id}/${decision}`, { method: 'POST' }),
    onSuccess: (r) => {
      toast.success(r.status === 'APPLIED' && !r.changed ? 'Approved. The earlier result is higher and stands' : 'Done');
      refresh();
    },
    onError: (e: Error) => toast.error(e.message),
    onSettled: () => setConfirm(null),
  });

  if (query.isLoading) return <LoadingState />;
  if (query.isError || !query.data) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  const sheet = query.data;
  const dirty = Object.keys(edits).length > 0 || Object.keys(dates).length > 0;
  const count = (status: string) => sheet.rows.filter((r) => r.status === status).length;
  const incomplete = sheet.rows.filter((r) => r.total === null).length;
  const invalid = Object.values(edits).some((row) =>
    sheet.components.some((c) => {
      const v = row[c.key];
      return v !== undefined && v !== '' && !(Number(v) >= 0 && Number(v) <= c.max);
    }),
  );

  const step = (action: string, label: string, ready: number, description: string) => (
    <Button
      variant="outline"
      disabled={!ready || dirty || advance.isPending}
      title={dirty ? 'Save your marks first' : undefined}
      onClick={() => setConfirm({ title: `${label}?`, description, confirmLabel: label, run: () => advance.mutate(action) })}
    >
      {label} ({ready})
    </Button>
  );

  const openChange = (kind: ResultChange['kind'], row: Sheet['rows'][number]) => {
    const parts = sheet.components.filter((c) => kind === 'CORRECTION' || c.key === 'final');
    requestChange.reset();
    setChange({
      kind,
      resultId: row.resultId!,
      title: `${kind === 'CORRECTION' ? 'Correct result' : 'Supplementary exam'}: ${row.name}`,
      fields: [
        ...parts.map((c): Field => ({
          name: c.key,
          label: kind === 'CORRECTION' ? `${c.label} / ${c.max}` : `Supplementary exam mark / ${c.max}`,
          type: 'number',
          required: true,
        })),
        ...(kind === 'SUPPLEMENTARY' ? [{ name: 'examDate', label: 'Exam date', type: 'date' } as Field] : []),
        { name: 'reason', label: 'Reason', type: 'textarea', required: true },
      ],
      record: { id: row.resultId!, ...(kind === 'CORRECTION' ? row.scores : {}) },
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" size="sm" onClick={onBack}>
          <ArrowLeft /> Subjects
        </Button>
        <div>
          <h2 className="font-semibold">{sheet.course.code} {sheet.course.title}</h2>
          <p className="text-sm text-muted-foreground">{sheet.semester.name}</p>
        </div>
      </div>

      <Card className="flex flex-wrap gap-4 p-4 text-sm">
        {sheet.components.filter((c) => c.key !== 'assessment').map((c) => (
          <label key={c.key} className="space-y-1">
            <span className="text-muted-foreground">{c.label} date</span>
            <Input type="date" value={dates[c.key as 'midterm' | 'final'] ?? c.date ?? ''}
              onChange={(e) => setDates((d) => ({ ...d, [c.key]: e.target.value }))} />
          </label>
        ))}
      </Card>

      <Card className="overflow-hidden">
        {!sheet.rows.length ? (
          <EmptyState message="No students are registered for this subject in this semester." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead>Student</TableHead>
                {sheet.components.map((c) => <TableHead key={c.key}>{c.label} / {c.max}</TableHead>)}
                <TableHead>Total / 100</TableHead>
                <TableHead>Grade</TableHead>
                <TableHead>Status</TableHead>
                <TableHead><span className="sr-only">Actions</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sheet.rows.map((r) => (
                <TableRow key={r.studentProfileId}>
                  <TableCell>
                    {r.name}
                    <span className="block text-xs text-muted-foreground">{r.studentId}</span>
                  </TableCell>
                  {sheet.components.map((c) => {
                    const value = edits[r.studentProfileId]?.[c.key] ?? r.scores[c.key] ?? '';
                    const bad = value !== '' && !(Number(value) >= 0 && Number(value) <= c.max);
                    return (
                      <TableCell key={c.key}>
                        {r.locked ? (
                          r.scores[c.key] ?? '—'
                        ) : (
                          <Input type="number" min={0} max={c.max} step="any" className="w-24" value={value}
                            aria-label={`${c.label} for ${r.name}`} aria-invalid={bad}
                            onChange={(e) =>
                              setEdits((all) => ({
                                ...all,
                                [r.studentProfileId]: { ...all[r.studentProfileId], [c.key]: e.target.value },
                              }))
                            } />
                        )}
                        {bad && <span className="block text-xs text-destructive">0 to {c.max}</span>}
                      </TableCell>
                    );
                  })}
                  <TableCell className="font-medium">{r.total ?? '—'}</TableCell>
                  <TableCell>
                    {r.grade ?? '—'}
                    {r.supplementary && <span className="block text-xs text-muted-foreground">Supplementary</span>}
                  </TableCell>
                  <TableCell>
                    {r.status ? (
                      <Badge variant={r.status === 'PUBLISHED' ? 'default' : 'secondary'}>{STATUS[r.status]}</Badge>
                    ) : (
                      <span className="text-sm text-muted-foreground">Incomplete</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    {r.status === 'PUBLISHED' &&
                      (r.pendingChange ? (
                        <span className="text-sm text-muted-foreground">Change pending</span>
                      ) : (
                        <div className="flex justify-end gap-2">
                          <Button size="sm" variant="outline" onClick={() => openChange('CORRECTION', r)}>Correct</Button>
                          {r.failed && !r.supplementary && (
                            <Button size="sm" variant="outline" onClick={() => openChange('SUPPLEMENTARY', r)}>
                              Supplementary
                            </Button>
                          )}
                        </div>
                      ))}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}

        <div className="flex flex-wrap items-center gap-2 border-t p-3">
          <Button disabled={!dirty || invalid || save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? 'Saving…' : 'Save marks'}
          </Button>
          <div className="flex flex-wrap gap-2 sm:ml-auto">
            {step('submit', 'Submit', count('DRAFT'), incomplete
              ? `${incomplete} student(s) have unfinished marks and are left out. Marks of the rest are locked.`
              : 'Marks are locked while results wait for approval.')}
            {step('approve', 'Approve', count('PENDING_APPROVAL'), 'You are recorded as the approver.')}
            {step('publish', 'Publish', count('APPROVED'), 'Students will see these results. Published marks cannot be edited here.')}
            {step('return', 'Return to draft', count('PENDING_APPROVAL') + count('APPROVED'), 'Marks can be edited again.')}
          </div>
        </div>
      </Card>

      <ResultChanges
        changes={sheet.changes}
        pending={decide.isPending}
        onDecide={(c, decision) =>
          setConfirm({
            title: decision === 'approve' ? 'Approve this change?' : 'Reject this change?',
            description:
              decision === 'approve'
                ? `${c.student} will see the new result. The earlier one is kept in this history.`
                : 'The published result stays as it is.',
            confirmLabel: decision === 'approve' ? 'Approve' : 'Reject',
            run: () => decide.mutate({ id: c.id, decision }),
          })
        }
      />

      <FormDialog
        open={Boolean(change)}
        title={change?.title ?? ''}
        fields={change?.fields ?? []}
        record={change?.record ?? null}
        pending={requestChange.isPending}
        error={requestChange.isError ? (requestChange.error as Error).message : null}
        onClose={() => setChange(null)}
        onSubmit={(values) => change && requestChange.mutate({ form: change, values })}
      />

      <ConfirmDialog request={confirm} pending={advance.isPending || decide.isPending} onClose={() => setConfirm(null)} />
    </div>
  );
}
