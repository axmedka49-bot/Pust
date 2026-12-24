'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Users } from 'lucide-react';
import { toast } from 'sonner';
import { bulkBillSemester, previewBulkBill } from '@/lib/finance-api';
import { listAll } from '@/lib/academics';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { TableRow, TableCell } from '@/components/ui/table';
import { InstallmentFields, SINGLE_PAYMENT, type InstallmentChoice } from './installment-fields';
import { BillingSettings } from './billing-settings';
import { Pager, usePaged } from './pager';
import { CardShell, TableShell, fmt, selectCls } from './shared';

interface SemesterRow { id: string; name: string; academicYearId: string; number: number }
interface YearRow { id: string; name: string }
interface BatchRow { id: string; name: string; programId: string }
interface ProgramRow { id: string; name: string; code: string }

/** Bills the students registered for a semester. Pick the period, program and batch, review who is eligible, then bill. */
export function BillSemesterTab({ onDone }: { onDone?: () => void }) {
  const qc = useQueryClient();
  const [semesterId, setSemesterId] = useState('');
  const [programId, setProgramId] = useState('');
  const [batchId, setBatchId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [plan, setPlan] = useState<InstallmentChoice>(SINGLE_PAYMENT);
  const [left, setLeft] = useState<Set<string>>(new Set());

  const semesters = useQuery({ queryKey: ['finance-bill-semesters'], queryFn: () => listAll<SemesterRow>('semesters') });
  const years = useQuery({ queryKey: ['finance-bill-years'], queryFn: () => listAll<YearRow>('academic-years') });
  const programs = useQuery({ queryKey: ['finance-bill-programs'], queryFn: () => listAll<ProgramRow>('programs') });
  const batches = useQuery({ queryKey: ['finance-bill-batches'], queryFn: () => listAll<BatchRow>('batches') });

  const periods = useMemo(() => {
    const year = new Map((years.data ?? []).map((y) => [y.id, y.name]));
    return (semesters.data ?? [])
      .map((s) => ({ id: s.id, label: `${year.get(s.academicYearId) ?? 'Year'} · ${s.name}`, year: year.get(s.academicYearId) ?? '', number: s.number }))
      .sort((a, b) => b.year.localeCompare(a.year) || a.number - b.number);
  }, [semesters.data, years.data]);
  const programBatches = (batches.data ?? []).filter((b) => !programId || b.programId === programId);

  const preview = useQuery({
    queryKey: ['finance-bill-preview', semesterId, programId, batchId],
    queryFn: () => previewBulkBill({ semesterId, programId: programId || undefined, batchId: batchId || undefined }),
    enabled: Boolean(semesterId),
  });
  const eligible = preview.data?.eligible ?? [];
  const chosen = eligible.filter((s) => !left.has(s.id));
  const total = chosen.reduce((t, s) => t + s.total, 0);
  const { rows, pager } = usePaged(eligible, 'students');

  const bill = useMutation({
    mutationFn: () =>
      bulkBillSemester({
        semesterId,
        programId: programId || undefined,
        batchId: batchId || undefined,
        studentProfileIds: chosen.map((s) => s.id),
        dueDate: dueDate || undefined,
        installments: plan.installments > 1 ? plan.installments : undefined,
        intervalMonths: plan.installments > 1 ? plan.intervalMonths : undefined,
      }),
    onSuccess: (r) => {
      toast.success(`Billed ${r.billed} fee lines to ${chosen.length} students.`);
      setDueDate('');
      setLeft(new Set());
      for (const k of ['finance-invoices', 'finance-summary', 'finance-bill-preview', 'finance-clearance']) qc.invalidateQueries({ queryKey: [k] });
      onDone?.();
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to bill the semester'),
  });

  const toggle = (id: string) => setLeft((cur) => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const d = preview.data;

  return (
    <div className="space-y-6">
      <CardShell
        title="Bill a semester"
        description="Charges the active fee structures to students registered for the semester, with discounts and scholarships applied. A student is only billed for fees they do not already have this semester."
        icon={<Users className="h-5 w-5" />}
        filters={
          <>
            <select value={semesterId} onChange={(e) => { setSemesterId(e.target.value); setLeft(new Set()); }} className={`${selectCls} min-w-64`}>
              <option value="">Academic year & semester…</option>
              {periods.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
            <select value={programId} onChange={(e) => { setProgramId(e.target.value); setBatchId(''); setLeft(new Set()); }} className={selectCls}>
              <option value="">All programs</option>
              {(programs.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <select value={batchId} onChange={(e) => { setBatchId(e.target.value); setLeft(new Set()); }} className={selectCls}>
              <option value="">All batches</option>
              {programBatches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </>
        }
      >
        {!semesterId ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Choose the academic year and semester to see who can be billed.</p>
        ) : (
          <>
            {d ? (
              <p className="mb-4 text-sm text-muted-foreground">
                <b className="text-foreground">{eligible.length}</b> ready to bill · {d.alreadyBilled} already billed for every fee · {d.noFee} with no fee that applies · {d.registered} registered
              </p>
            ) : null}
            <div className="overflow-x-auto">
              <TableShell
                loading={preview.isLoading}
                error={preview.error as Error}
                headers={[
                  <input key="all" type="checkbox" aria-label="Select all" checked={eligible.length > 0 && left.size === 0} onChange={(e) => setLeft(e.target.checked ? new Set() : new Set(eligible.map((s) => s.id)))} />,
                  'Student', 'Program / batch', 'Fees', 'Total',
                ]}
              >
                {rows.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell><input type="checkbox" checked={!left.has(s.id)} onChange={() => toggle(s.id)} aria-label={`Bill ${s.name}`} /></TableCell>
                    <TableCell><div className="text-sm font-medium">{s.name}</div><div className="font-mono text-xs text-muted-foreground">{s.studentId}</div></TableCell>
                    <TableCell className="text-sm">{s.program ?? '—'}{s.batch ? ` / ${s.batch}` : ''}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{s.lines.map((l) => `${l.item} ${fmt(l.amount)}`).join(' · ')}</TableCell>
                    <TableCell className="text-sm font-medium">{fmt(s.total)}</TableCell>
                  </TableRow>
                ))}
              </TableShell>
            </div>
            {!preview.isLoading && eligible.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                {d?.registered ? 'Everyone registered here is already billed, or has no fee that applies.' : 'No students are registered for this semester with these filters. Register them in Semester registration first.'}
              </p>
            ) : null}
            <Pager {...pager} />

            {eligible.length ? (
              <div className="mt-5 flex flex-wrap items-end gap-4 border-t pt-4">
                <InstallmentFields value={plan} onChange={setPlan} />
                <div className="space-y-1.5">
                  <Label>{plan.installments > 1 ? 'First due date' : 'Due date (optional)'}</Label>
                  <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="w-auto" />
                </div>
                <Button onClick={() => bill.mutate()} disabled={bill.isPending || chosen.length === 0}>
                  {bill.isPending ? 'Billing…' : `Bill ${chosen.length} student${chosen.length === 1 ? '' : 's'} (${fmt(total)})`}
                </Button>
              </div>
            ) : null}
          </>
        )}
      </CardShell>
      <BillingSettings />
    </div>
  );
}
