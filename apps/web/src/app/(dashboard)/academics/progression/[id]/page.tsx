'use client';

import { use, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import type { Field, Row } from '@/lib/academics';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ConfirmDialog, type Confirmation } from '@/components/data/confirm-dialog';
import { FormDialog } from '@/components/data/form-dialog';
import { EmptyState, ErrorState, LoadingState } from '@/components/data/states';
import { StatTile } from '@/components/data/stat-tile';
import { OUTCOMES, OUTCOME_LABEL, RUN_STATUS_LABEL, type Outcome } from '@/components/academics/progression/outcomes';

interface Entry {
  id: string;
  studentProfileId: string;
  studentId: string;
  name: string;
  semesterNumber: number;
  semesterGpa: number | null;
  cgpa: number | null;
  creditsEarned: number;
  failedCourses: string[];
  notes: string[];
  recommendation: Outcome;
  decision: Outcome;
  overrideReason: string | null;
  executedAt: string | null;
  error: string | null;
}

interface Run {
  status: string;
  scope: string;
  createdByName: string | null;
  approvedByName: string | null;
  fromSemester: { name: string };
  toSemester: { name: string };
  entries: Entry[];
}

const DECISION_FIELDS: Field[] = [
  { name: 'decision', label: 'Decision', type: 'select', options: [...OUTCOMES], required: true },
  { name: 'reason', label: 'Reason', type: 'textarea', required: true },
];

export default function ProgressionRunPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const qc = useQueryClient();
  const base = `/api/v1/academics/progression/runs/${id}`;
  const [filter, setFilter] = useState<Outcome | ''>('');
  const [editing, setEditing] = useState<Entry | null>(null);
  const [confirm, setConfirm] = useState<Confirmation | null>(null);

  const query = useQuery({ queryKey: ['progression-run', id], queryFn: () => api<Run>(base) });
  const refresh = () => {
    for (const key of ['progression-run', 'progression-runs', 'registration-candidates', 'academic-dashboard']) {
      qc.invalidateQueries({ queryKey: [key] });
    }
  };

  const step = useMutation({
    mutationFn: (path: string) =>
      api<{ moved?: number; completedProgram?: number; held?: number; errors?: number }>(`${base}/${path}`, {
        method: 'POST',
        body: path === 'execute' ? { registerCourses: true } : undefined,
      }),
    onSuccess: (r, path) => {
      toast.success(
        path === 'execute'
          ? `${r.moved} moved, ${r.completedProgram} completed the program, ${r.held} held, ${r.errors} with problems`
          : 'Updated',
      );
      refresh();
    },
    onError: (error: Error) => toast.error(error.message),
    onSettled: () => setConfirm(null),
  });

  const decide = useMutation({
    mutationFn: (v: Row) =>
      api(`${base}/entries/${editing!.id}${query.data?.status === 'EXECUTED' ? '/correct' : ''}`, {
        method: query.data?.status === 'EXECUTED' ? 'POST' : 'PATCH',
        body: { decision: v.decision, reason: v.reason },
      }),
    onSuccess: () => {
      toast.success('Decision saved');
      setEditing(null);
      refresh();
    },
  });

  if (query.isLoading) return <LoadingState rows={8} />;
  if (query.isError || !query.data) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  const run = query.data;
  const rows = run.entries.filter((e) => !filter || e.decision === filter);

  const ask = (path: string, label: string, description: string) =>
    setConfirm({ title: `${label}?`, description, confirmLabel: label, destructive: path === 'cancel', run: () => step.mutate(path) });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold">
            {run.fromSemester.name} → {run.toSemester.name}
            <Badge variant={run.status === 'CANCELLED' ? 'outline' : run.status === 'EXECUTED' ? 'default' : 'secondary'}>
              {RUN_STATUS_LABEL[run.status]}
            </Badge>
          </h1>
          <p className="text-sm text-muted-foreground">
            {run.scope} · prepared by {run.createdByName ?? 'unknown'}
            {run.approvedByName && ` · approved by ${run.approvedByName}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {run.status === 'DRAFT' && (
            <>
              <Button variant="outline" onClick={() => ask('evaluate', 'Evaluate again', 'Results and rules are read again. Decisions you changed are reset.')}>
                Evaluate again
              </Button>
              <Button onClick={() => ask('submit', 'Submit for approval', 'Decisions cannot be changed while the run awaits approval.')}>
                Submit for approval
              </Button>
            </>
          )}
          {run.status === 'SUBMITTED' && (
            <>
              <Button variant="outline" onClick={() => ask('return', 'Return for changes', 'The run goes back to review.')}>
                Return
              </Button>
              <Button onClick={() => ask('approve', 'Approve', 'You are recorded as the approver.')}>Approve</Button>
            </>
          )}
          {run.status === 'APPROVED' && (
            <Button onClick={() => ask('execute', 'Execute', `The ${run.fromSemester.name} registrations are completed and students are registered for ${run.toSemester.name}. Pending students are not moved.`)}>
              Execute
            </Button>
          )}
          {['DRAFT', 'SUBMITTED', 'APPROVED'].includes(run.status) && (
            <Button variant="outline" onClick={() => ask('cancel', 'Cancel evaluation', 'No student is changed. They can be evaluated again.')}>
              Cancel evaluation
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <StatTile label="Evaluated" value={run.entries.length} />
        {OUTCOMES.map((o) => (
          <StatTile key={o} label={OUTCOME_LABEL[o]} value={run.entries.filter((e) => e.decision === o).length} />
        ))}
      </div>

      <Card className="overflow-hidden">
        <div className="border-b p-3">
          <select
            aria-label="Decision"
            className="h-9 rounded-md border border-input bg-background px-3 text-sm"
            value={filter}
            onChange={(e) => setFilter(e.target.value as Outcome | '')}
          >
            <option value="">All decisions</option>
            {OUTCOMES.map((o) => (
              <option key={o} value={o}>
                {OUTCOME_LABEL[o]}
              </option>
            ))}
          </select>
        </div>
        {!rows.length ? (
          <EmptyState message="No students with this decision." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead>Student</TableHead>
                <TableHead>Sem.</TableHead>
                <TableHead>GPA</TableHead>
                <TableHead>CGPA</TableHead>
                <TableHead>Credits</TableHead>
                <TableHead>Decision</TableHead>
                <TableHead>Notes</TableHead>
                <TableHead>
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((e) => {
                const editable = run.status === 'DRAFT' ? e.recommendation !== 'PENDING' : run.status === 'EXECUTED' && Boolean(e.executedAt);
                return (
                  <TableRow key={e.id}>
                    <TableCell>
                      <Link href={`/students/${e.studentProfileId}`} className="text-primary hover:underline">
                        {e.name}
                      </Link>
                      <span className="block text-xs text-muted-foreground">{e.studentId}</span>
                    </TableCell>
                    <TableCell>{e.semesterNumber}</TableCell>
                    <TableCell>{e.semesterGpa?.toFixed(2) ?? '—'}</TableCell>
                    <TableCell>{e.cgpa?.toFixed(2) ?? '—'}</TableCell>
                    <TableCell>{e.creditsEarned}</TableCell>
                    <TableCell>
                      {OUTCOME_LABEL[e.decision]}
                      {e.decision !== e.recommendation && (
                        <span className="block text-xs text-muted-foreground">Recommended: {OUTCOME_LABEL[e.recommendation]}</span>
                      )}
                    </TableCell>
                    <TableCell className="max-w-xs text-sm">
                      {e.notes.join('; ')}
                      {e.overrideReason && <span className="block text-muted-foreground">Changed: {e.overrideReason}</span>}
                      {e.error && <span className="block text-destructive">{e.error}</span>}
                    </TableCell>
                    <TableCell className="text-right">
                      {editable && (
                        <Button size="sm" variant="ghost" onClick={() => { decide.reset(); setEditing(e); }}>
                          {run.status === 'EXECUTED' ? 'Correct' : 'Change'}
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Card>

      <FormDialog
        open={Boolean(editing)}
        title={`${run.status === 'EXECUTED' ? 'Correct' : 'Change'} decision for ${editing?.name ?? ''}`}
        fields={DECISION_FIELDS}
        record={editing ? { decision: editing.decision, reason: '' } : null}
        pending={decide.isPending}
        error={decide.isError ? (decide.error as Error).message : null}
        onClose={() => setEditing(null)}
        onSubmit={(v) => decide.mutate(v)}
      />
      <ConfirmDialog request={confirm} pending={step.isPending} onClose={() => setConfirm(null)} />
    </div>
  );
}
