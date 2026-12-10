'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import type { Field, Row } from '@/lib/academics';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ConfirmDialog, type Confirmation } from '@/components/data/confirm-dialog';
import { FormDialog } from '@/components/data/form-dialog';
import { ErrorState, LoadingState } from '@/components/data/states';

const SCALE = '/api/v1/academics/grading-scale';
const RULES = '/api/v1/academics/progression/policies';

interface Band {
  letter: string;
  minScore: number | string;
  points: number | string;
}

const RULE_FIELDS: Field[] = [
  { name: 'minCgpa', label: 'Probation below CGPA', type: 'number', required: true },
  { name: 'promoteMaxFailed', label: 'Outstanding courses allowed for promotion', type: 'number', required: true },
  { name: 'conditionalMaxFailed', label: 'Allowed for conditional promotion', type: 'number', required: true },
  { name: 'repeatBelowGpa', label: 'Repeat below semester GPA (0 = off)', type: 'number', required: true },
  { name: 'minSemesterCredits', label: 'Credits needed per semester (0 = off)', type: 'number', required: true },
];
const PROGRAM_FIELD: Field = { name: 'programId', label: 'Program', type: 'select', optionsFrom: 'programs', required: true };
const APPROVER_FIELD: Field = { name: 'requireSeparateApprover', label: 'Approver must differ from preparer', type: 'boolean' };

function ScaleCard() {
  const qc = useQueryClient();
  const scale = useQuery({ queryKey: ['grading-scale'], queryFn: () => api<Band[]>(SCALE) });
  const [bands, setBands] = useState<Band[]>([]);
  useEffect(() => {
    if (scale.data) setBands(scale.data.map(({ letter, minScore, points }) => ({ letter, minScore, points })));
  }, [scale.data]);

  const save = useMutation({
    mutationFn: () =>
      api(SCALE, {
        method: 'PUT',
        body: { bands: bands.map((b) => ({ letter: b.letter, minScore: Number(b.minScore), points: Number(b.points) })) },
      }),
    onSuccess: () => {
      toast.success('Grading scale saved');
      qc.invalidateQueries({ queryKey: ['grading-scale'] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const set = (index: number, change: Partial<Band>) =>
    setBands((all) => all.map((b, i) => (i === index ? { ...b, ...change } : b)));

  return (
    <Card className="overflow-hidden">
      <div className="border-b p-3">
        <h2 className="font-semibold">Grading scale</h2>
        <p className="text-sm text-muted-foreground">
          A grade with 0 points is a fail. Changes apply to grades computed afterwards, not to published results.
        </p>
      </div>
      {scale.isLoading ? (
        <LoadingState />
      ) : scale.isError ? (
        <ErrorState error={scale.error} onRetry={() => scale.refetch()} />
      ) : (
        <>
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead>Grade</TableHead>
                <TableHead>From score</TableHead>
                <TableHead>Points</TableHead>
                <TableHead className="w-12">
                  <span className="sr-only">Remove</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {bands.map((b, i) => (
                <TableRow key={i}>
                  <TableCell>
                    <Input aria-label="Grade" value={b.letter} onChange={(e) => set(i, { letter: e.target.value })} className="w-20" />
                  </TableCell>
                  <TableCell>
                    <Input aria-label="From score" type="number" step="any" value={b.minScore} onChange={(e) => set(i, { minScore: e.target.value })} className="w-24" />
                  </TableCell>
                  <TableCell>
                    <Input aria-label="Points" type="number" step="any" value={b.points} onChange={(e) => set(i, { points: e.target.value })} className="w-24" />
                  </TableCell>
                  <TableCell>
                    <Button variant="ghost" size="icon" aria-label={`Remove ${b.letter}`} onClick={() => setBands((all) => all.filter((_, x) => x !== i))}>
                      <Trash2 />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <div className="flex gap-2 border-t p-3">
            <Button variant="outline" size="sm" onClick={() => setBands((all) => [...all, { letter: '', minScore: '', points: '' }])}>
              <Plus /> Add grade
            </Button>
            <Button size="sm" disabled={save.isPending || !bands.length} onClick={() => save.mutate()}>
              {save.isPending ? 'Saving…' : 'Save scale'}
            </Button>
          </div>
        </>
      )}
    </Card>
  );
}

function RulesCard() {
  const qc = useQueryClient();
  const rules = useQuery({ queryKey: ['progression-policies'], queryFn: () => api<{ default: Row; programs: Row[] }>(RULES) });
  const [editing, setEditing] = useState<{ record: Row; kind: 'default' | 'program' | 'new' } | null>(null);
  const [confirm, setConfirm] = useState<Confirmation | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ['progression-policies'] });

  const save = useMutation({
    mutationFn: (v: Row) => {
      const body: Row = Object.fromEntries(RULE_FIELDS.map((f) => [f.name, Number(v[f.name])]));
      if (editing?.kind === 'default') body.requireSeparateApprover = v.requireSeparateApprover;
      else body.programId = v.programId || editing?.record.programId;
      return api(RULES, { method: 'PUT', body });
    },
    onSuccess: () => {
      toast.success('Rules saved');
      setEditing(null);
      refresh();
    },
  });
  const remove = useMutation({
    mutationFn: (programId: string) => api(`${RULES}/${programId}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Program now uses the default rules');
      refresh();
    },
    onError: (error: Error) => toast.error(error.message),
    onSettled: () => setConfirm(null),
  });

  const open = (record: Row, kind: 'default' | 'program' | 'new') => {
    save.reset();
    setEditing({ record, kind });
  };
  const summary = (r: Row) =>
    `CGPA ${r.minCgpa} · promote ≤${r.promoteMaxFailed} failed · conditional ≤${r.conditionalMaxFailed} · repeat below GPA ${r.repeatBelowGpa} · min ${r.minSemesterCredits} credits`;

  const fields = !editing
    ? RULE_FIELDS
    : editing.kind === 'default'
      ? [...RULE_FIELDS, APPROVER_FIELD]
      : editing.kind === 'new'
        ? [PROGRAM_FIELD, ...RULE_FIELDS]
        : RULE_FIELDS;

  return (
    <Card className="space-y-3 p-4">
      <h2 className="font-semibold">Progression rules</h2>
      {rules.isLoading ? (
        <LoadingState rows={3} />
      ) : rules.isError || !rules.data ? (
        <ErrorState error={rules.error} onRetry={() => rules.refetch()} />
      ) : (
        <ul className="divide-y text-sm">
          <li className="flex items-center justify-between gap-3 py-2">
            <span>
              <strong>All programs</strong>
              <span className="block text-muted-foreground">{summary(rules.data.default)}</span>
            </span>
            <Button size="sm" variant="outline" onClick={() => open(rules.data.default, 'default')}>
              Edit
            </Button>
          </li>
          {rules.data.programs.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 py-2">
              <span>
                <strong>{p.programName}</strong>
                <span className="block text-muted-foreground">{summary(p)}</span>
              </span>
              <span className="flex gap-1">
                <Button size="sm" variant="outline" onClick={() => open(p, 'program')}>
                  Edit
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Remove rules for ${p.programName}`}
                  onClick={() =>
                    setConfirm({
                      title: `Remove rules for ${p.programName}?`,
                      description: 'The program goes back to the default rules.',
                      confirmLabel: 'Remove',
                      destructive: true,
                      run: () => remove.mutate(p.programId),
                    })
                  }
                >
                  <Trash2 />
                </Button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {rules.data && (
        <Button size="sm" variant="outline" onClick={() => open({ ...rules.data.default, programId: '' }, 'new')}>
          <Plus /> Different rules for a program
        </Button>
      )}
      <FormDialog
        open={Boolean(editing)}
        title="Progression rules"
        fields={fields}
        record={editing?.record ?? null}
        pending={save.isPending}
        error={save.isError ? (save.error as Error).message : null}
        onClose={() => setEditing(null)}
        onSubmit={(v) => save.mutate(v)}
      />
      <ConfirmDialog request={confirm} pending={remove.isPending} onClose={() => setConfirm(null)} />
    </Card>
  );
}

export default function GradingPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Grading and progression rules</h1>
        <p className="text-sm text-muted-foreground">How scores become grades, and how students move between semesters.</p>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <ScaleCard />
        <RulesCard />
      </div>
    </div>
  );
}
