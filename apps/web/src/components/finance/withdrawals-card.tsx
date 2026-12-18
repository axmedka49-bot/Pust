'use client';

import { Fragment, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { UserMinus } from 'lucide-react';
import { Permission } from '@university-erp/shared';
import { withdrawalReview } from '@/lib/finance-api';
import { useAuth } from '@/lib/auth-context';
import { Button } from '@/components/ui/button';
import { TableRow, TableCell } from '@/components/ui/table';
import { CardShell, TableShell, fmt } from './shared';
import { RefundForm } from './refund-form';

/** Paid invoices of students who withdrew. Shown only when there are some. */
export function WithdrawalsCard() {
  const may = (useAuth().user?.permissions ?? []).includes(Permission.REVERSE_PAYMENTS);
  const [open, setOpen] = useState<string | null>(null);
  const q = useQuery({ queryKey: ['finance-withdrawals'], queryFn: withdrawalReview });
  if (!q.data?.length) return null;
  return (
    <CardShell title="Withdrawals to review" description="These students withdrew from the semester but paid some of its fees. Decide how much goes back to them as credit." icon={<UserMinus className="h-5 w-5" />}>
      <div className="overflow-x-auto">
        <TableShell loading={false} headers={['Student', 'Invoice', 'Semester', 'Paid', 'Withdrew', ''] as never}>
          {q.data.map((r) => (
            <Fragment key={r.id}>
              <TableRow>
                <TableCell><div className="text-sm font-medium">{r.name}</div><div className="font-mono text-xs text-muted-foreground">{r.studentId}</div></TableCell>
                <TableCell className="text-sm">{r.item}<div className="font-mono text-xs text-muted-foreground">{r.number}</div></TableCell>
                <TableCell className="text-sm">{r.semester ?? '—'}</TableCell>
                <TableCell className="text-sm">{fmt(r.paidAmount)} of {fmt(r.amount)}</TableCell>
                <TableCell className="text-sm">{r.withdrawnAt ? new Date(r.withdrawnAt).toLocaleDateString() : '—'}</TableCell>
                <TableCell className="text-right">{may ? <Button variant="outline" size="sm" onClick={() => setOpen(open === r.id ? null : r.id)}>{open === r.id ? 'Close' : 'Refund'}</Button> : null}</TableCell>
              </TableRow>
              {open === r.id ? (
                <TableRow><TableCell colSpan={6} className="bg-muted/40"><RefundForm invoiceId={r.id} paid={r.paidAmount} onDone={() => setOpen(null)} /></TableCell></TableRow>
              ) : null}
            </Fragment>
          ))}
        </TableShell>
      </div>
    </CardShell>
  );
}
