'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PiggyBank } from 'lucide-react';
import { toast } from 'sonner';
import { Permission } from '@university-erp/shared';
import { getStudentCredit, refundStudentCredit } from '@/lib/finance-api';
import { listStudents } from '@/lib/students-api';
import { useAuth } from '@/lib/auth-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { CardShell, fmt, selectCls } from './shared';

/** What a student holds with the university: overpayments, and what has been used or paid back. */
export function CreditCard() {
  const qc = useQueryClient();
  const mayRefund = (useAuth().user?.permissions ?? []).includes(Permission.REVERSE_PAYMENTS);
  const [studentId, setStudentId] = useState('');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');

  const students = useQuery({
    queryKey: ['finance-invoice-students'],
    queryFn: () => listStudents({ limit: 1000 }).then((r) => r.data),
  });
  const credit = useQuery({
    queryKey: ['finance-credit', studentId],
    queryFn: () => getStudentCredit(studentId),
    enabled: Boolean(studentId),
  });

  const refund = useMutation({
    mutationFn: () => refundStudentCredit(studentId, Number(amount), reason),
    onSuccess: () => {
      toast.success('Credit refunded');
      setAmount('');
      setReason('');
      qc.invalidateQueries({ queryKey: ['finance-credit'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <CardShell
      title="Student credit"
      description="Money a student paid above an invoice is kept here. It can pay a later invoice or be refunded."
      icon={<PiggyBank className="h-5 w-5" />}
    >
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-1.5">
          <Label>Student</Label>
          <select value={studentId} onChange={(e) => setStudentId(e.target.value)} className={selectCls}>
            <option value="">Select student…</option>
            {(students.data ?? []).map((s) => (
              <option key={s.id} value={s.id}>{s.user.firstName} {s.user.lastName} ({s.studentId})</option>
            ))}
          </select>
        </div>
        {studentId ? (
          <div className="lg:col-span-2">
            <p className="text-sm text-muted-foreground">Credit held</p>
            <p className="text-2xl font-semibold">{credit.data ? fmt(credit.data.balance) : '…'}</p>
            {credit.data && credit.data.entries.length > 0 ? (
              <ul className="mt-3 space-y-1 text-sm">
                {credit.data.entries.slice(0, 6).map((e) => (
                  <li key={e.id} className="flex justify-between border-b border-border/50 pb-1">
                    <span className="text-muted-foreground">{new Date(e.createdAt).toLocaleDateString()} · {e.reason}</span>
                    <span className={e.amount >= 0 ? 'font-medium text-emerald-600' : 'font-medium text-destructive'}>{e.amount >= 0 ? '+' : ''}{fmt(e.amount)}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            {mayRefund && credit.data && credit.data.balance > 0 ? (
              <div className="mt-4 flex flex-wrap items-end gap-3">
                <div className="space-y-1">
                  <Label>Refund amount</Label>
                  <Input type="number" min="0.01" max={credit.data.balance} className="w-36" value={amount} onChange={(e) => setAmount(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label>Reason</Label>
                  <Input className="w-64" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why the money goes back" />
                </div>
                <Button size="sm" variant="outline" onClick={() => refund.mutate()} disabled={refund.isPending || !amount || reason.trim().length < 3}>
                  Refund credit
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </CardShell>
  );
}
