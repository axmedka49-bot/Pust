'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { refundInvoice } from '@/lib/finance-api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { fmt } from './shared';

/** Cancels a paid invoice and returns a share of what was paid as student credit. The rest is kept. */
export function RefundForm({ invoiceId, paid, onDone }: { invoiceId: string; paid: number; onDone?: () => void }) {
  const qc = useQueryClient();
  const [percent, setPercent] = useState('100');
  const [reason, setReason] = useState('');
  const credit = Math.round(paid * Math.min(Math.max(Number(percent) || 0, 0), 100)) / 100;

  const run = useMutation({
    mutationFn: () => refundInvoice(invoiceId, { refundPercent: Number(percent), reason }),
    onSuccess: (r) => {
      toast.success(`Invoice cancelled. ${fmt(r.credit)} added to student credit, ${fmt(r.kept)} kept.`);
      for (const k of ['finance-invoices', 'finance-withdrawals', 'finance-credit', 'finance-summary', 'finance-clearance', 'finance-payments']) qc.invalidateQueries({ queryKey: [k] });
      onDone?.();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="space-y-1">
        <Label>Give back (% of {fmt(paid)} paid)</Label>
        <Input type="number" min="0" max="100" className="w-28" value={percent} onChange={(e) => setPercent(e.target.value)} />
      </div>
      <div className="space-y-1">
        <Label>Reason</Label>
        <Input className="w-64" placeholder="e.g. Withdrew in week 2" value={reason} onChange={(e) => setReason(e.target.value)} />
      </div>
      <Button size="sm" variant="destructive" onClick={() => run.mutate()} disabled={run.isPending || reason.trim().length < 3 || percent === ''}>
        Cancel invoice, credit {fmt(credit)}
      </Button>
    </div>
  );
}
