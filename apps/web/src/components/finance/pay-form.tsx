'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CircleDollarSign, Loader2 } from 'lucide-react';
import { applyCredit, getStudentCredit, recordPayment, type Invoice } from '@/lib/finance-api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { fmt, selectCls } from './shared';

/** Takes a payment (or student credit) against one invoice. Used from Invoices and from Clearance. */
export function PayForm({ inv, onDone }: { inv: Invoice; onDone?: () => void }) {
  const qc = useQueryClient();
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('CASH');
  const outstanding = inv.amount - inv.paidAmount;

  const credit = useQuery({ queryKey: ['finance-credit', inv.studentProfileId], queryFn: () => getStudentCredit(inv.studentProfileId) });
  const creditBalance = credit.data?.balance ?? 0;

  const refresh = () => {
    for (const k of ['finance-invoices', 'finance-credit', 'finance-summary', 'finance-payments', 'finance-clearance']) qc.invalidateQueries({ queryKey: [k] });
    onDone?.();
  };
  const pay = useMutation({
    mutationFn: () => recordPayment(inv.id, { amount: Number(amount), method: method as 'CARD' }),
    onSuccess: () => { setAmount(''); refresh(); },
  });
  const useCredit = useMutation({ mutationFn: () => applyCredit(inv.id), onSuccess: refresh });

  return (
    <div className="flex flex-wrap items-end gap-3 py-1">
      <div className="space-y-1">
        <Label>Amount received (balance {fmt(outstanding)})</Label>
        <Input type="number" min="0.01" className="w-40" value={amount} onChange={(e) => setAmount(e.target.value)} />
      </div>
      <div className="space-y-1">
        <Label>Method</Label>
        <select value={method} onChange={(e) => setMethod(e.target.value)} className={selectCls}>
          <option value="CASH">Cash</option>
          <option value="CARD">Card</option>
          <option value="BANK_TRANSFER">Bank transfer</option>
          <option value="MOBILE_MONEY">Mobile money</option>
          <option value="CHEQUE">Cheque</option>
          <option value="SCHOLARSHIP">Scholarship</option>
        </select>
      </div>
      <Button size="sm" onClick={() => pay.mutate()} disabled={pay.isPending || !amount || Number(amount) <= 0}>
        {pay.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CircleDollarSign className="h-4 w-4" />}
        Record payment
      </Button>
      {creditBalance > 0 ? (
        <Button size="sm" variant="outline" onClick={() => useCredit.mutate()} disabled={useCredit.isPending}>
          Apply student credit ({fmt(creditBalance)})
        </Button>
      ) : null}
      {Number(amount) > outstanding + 0.001 ? (
        <span className="text-sm text-amber-600">{fmt(Number(amount) - outstanding)} above the balance will be kept as student credit.</span>
      ) : null}
      {pay.isError ? <span className="text-sm text-destructive">{(pay.error as Error).message}</span> : null}
      {useCredit.isError ? <span className="text-sm text-destructive">{(useCredit.error as Error).message}</span> : null}
    </div>
  );
}
