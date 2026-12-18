'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { setInvoiceInstallments, type Invoice } from '@/lib/finance-api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { InstallmentFields, SINGLE_PAYMENT, type InstallmentChoice } from './installment-fields';
import { fmt } from './shared';

/** The payment schedule of an invoice, with a form to split it into installments. */
export function InstallmentPanel({ inv }: { inv: Invoice }) {
  const qc = useQueryClient();
  const [plan, setPlan] = useState<InstallmentChoice>(SINGLE_PAYMENT);
  const [first, setFirst] = useState('');
  const parts = inv.installments ?? [];

  const save = useMutation({
    mutationFn: () => setInvoiceInstallments(inv.id, { installments: plan.installments, firstDueDate: first, intervalMonths: plan.intervalMonths }),
    onSuccess: () => {
      toast.success(plan.installments > 1 ? 'Invoice split into installments' : 'Back to a single payment');
      qc.invalidateQueries({ queryKey: ['finance-invoices'] });
      qc.invalidateQueries({ queryKey: ['finance-clearance'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  let covered = inv.paidAmount;
  return (
    <div className="space-y-3 border-t pt-3">
      {parts.length ? (
        <ul className="space-y-1 text-sm">
          {parts.map((p) => {
            const paid = Math.min(Math.max(covered, 0), p.amount);
            covered -= p.amount;
            const done = paid >= p.amount - 0.004;
            const late = !done && new Date(p.dueDate) < new Date();
            return (
              <li key={p.seq} className="flex items-center gap-3">
                <span className="w-5 text-muted-foreground">{p.seq}.</span>
                <span className="w-28">{fmt(p.amount)}</span>
                <span className="w-32 text-muted-foreground">due {new Date(p.dueDate).toLocaleDateString()}</span>
                <span className={done ? 'text-emerald-600' : late ? 'text-destructive' : 'text-muted-foreground'}>{done ? 'Paid' : late ? 'Overdue' : paid > 0 ? `Paid ${fmt(paid)}` : 'Upcoming'}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">One payment{inv.dueDate ? `, due ${new Date(inv.dueDate).toLocaleDateString()}` : ''}.</p>
      )}
      <div className="flex flex-wrap items-end gap-3">
        <InstallmentFields value={plan} onChange={setPlan} />
        <div className="space-y-1.5">
          <Label>{plan.installments > 1 ? 'First due date' : 'Due date'}</Label>
          <Input type="date" value={first} onChange={(e) => setFirst(e.target.value)} className="w-auto" />
        </div>
        <Button size="sm" variant="outline" onClick={() => save.mutate()} disabled={save.isPending || !first}>
          {plan.installments > 1 ? 'Split invoice' : 'Set single payment'}
        </Button>
      </div>
    </div>
  );
}
