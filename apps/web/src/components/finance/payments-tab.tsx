'use client';

import { Fragment, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Search, Undo2, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { Permission } from '@university-erp/shared';
import { listPayments, downloadPaymentReceipt, reversePayment, type Payment } from '@/lib/finance-api';
import { useAuth } from '@/lib/auth-context';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { CardShell, TableShell, TitleCase, fmt, selectCls } from './shared';
import { TableRow, TableCell } from '@/components/ui/table';
import { StudentFilters, NO_FILTER, filterParams, type StudentFilter } from './student-filters';
import { CreditCard } from './credit-card';
import { Pager, useServerPaging } from './pager';

export function PaymentsTab() {
  const qc = useQueryClient();
  const mayReverse = (useAuth().user?.permissions ?? []).includes(Permission.REVERSE_PAYMENTS);
  const [search, setSearch] = useState('');
  const [method, setMethod] = useState('');
  const [who, setWho] = useState<StudentFilter>(NO_FILTER);
  const paging = useServerPaging('payments', [search, method, who]);
  const [reversing, setReversing] = useState<string | null>(null);
  const [reason, setReason] = useState('');

  const list = useQuery({
    queryKey: ['finance-payments', search, method, paging.page, paging.pageSize, who],
    queryFn: () => listPayments({ search: search || undefined, method: method || undefined, ...filterParams(who), page: paging.page, limit: paging.pageSize }),
  });

  const reverse = useMutation({
    mutationFn: (id: string) => reversePayment(id, reason),
    onSuccess: () => {
      toast.success('Payment reversed. The original receipt is kept.');
      setReversing(null);
      setReason('');
      qc.invalidateQueries({ queryKey: ['finance-payments'] });
      qc.invalidateQueries({ queryKey: ['finance-invoices'] });
      qc.invalidateQueries({ queryKey: ['finance-credit'] });
      qc.invalidateQueries({ queryKey: ['finance-summary'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const meta = list.data?.meta;
  const isReversal = (p: Payment) => Boolean(p.reversalOfId);

  return (
    <div className="space-y-6">
      <CreditCard />
      <CardShell
        title="Payment history"
        description="Every payment received, with its receipt and who took it. Use it to reprint a receipt or reverse a mistake. A reversal is a new entry; the original is never changed."
        icon={<Wallet className="h-5 w-5" />}
        filters={
        <>
            <StudentFilters value={who} onChange={setWho} />
            <div className="relative order-first min-w-56 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input placeholder="Search receipt, invoice, student…" value={search} onChange={(e) => setSearch(e.target.value)} className="w-full pl-9" />
            </div>
            <select value={method} onChange={(e) => setMethod(e.target.value)} className={selectCls}>
              <option value="">All methods</option>
              <option value="CASH">Cash</option>
              <option value="CARD">Card</option>
              <option value="BANK_TRANSFER">Bank transfer</option>
              <option value="MOBILE_MONEY">Mobile money</option>
              <option value="CHEQUE">Cheque</option>
              <option value="SCHOLARSHIP">Scholarship</option>
              <option value="STUDENT_CREDIT">Student credit</option>
            </select>
          </>
      }
      >
        <div className="overflow-x-auto">
          <TableShell
            loading={list.isLoading}
            error={list.error as Error}
            headers={['Receipt', 'Student', 'Invoice', 'Method', 'Amount', 'Received by', 'Date', ''] as any}
          >
            {(list.data?.data ?? []).map((p) => (
              <Fragment key={p.id}>
                <TableRow className={isReversal(p) ? 'bg-destructive/5' : undefined}>
                  <TableCell>
                    <div className="font-mono text-xs">{p.receiptNumber}</div>
                    {isReversal(p) ? <div className="text-xs text-destructive">Reversal of {p.reversalOf?.receiptNumber}</div> : null}
                    {p.reversal ? <div className="text-xs text-destructive">Reversed by {p.reversal.receiptNumber}</div> : null}
                  </TableCell>
                  <TableCell>
                    <div className="text-sm font-medium">{p.invoice.studentProfile.user.firstName} {p.invoice.studentProfile.user.lastName}</div>
                    <div className="text-xs text-muted-foreground font-mono">{p.invoice.studentProfile.studentId}</div>
                  </TableCell>
                  <TableCell>
                    <div className="text-sm">{p.invoice.item}</div>
                    <div className="font-mono text-xs text-muted-foreground">{p.invoice.number}</div>
                  </TableCell>
                  <TableCell className="text-sm">{TitleCase(p.method)}{p.ref && !isReversal(p) ? <div className="font-mono text-xs text-muted-foreground">{p.ref}</div> : null}</TableCell>
                  <TableCell className={`text-sm font-medium ${p.amount < 0 ? 'text-destructive' : ''}`}>
                    {fmt(p.amount)}
                    {p.excess > 0 ? <div className="text-xs font-normal text-amber-600">+{fmt(p.excess)} kept as credit</div> : null}
                    {isReversal(p) && p.reversalReason ? <div className="text-xs font-normal text-muted-foreground">{p.reversalReason}</div> : null}
                  </TableCell>
                  <TableCell className="text-sm">{p.recorder ? `${p.recorder.firstName} ${p.recorder.lastName}` : '—'}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{new Date(p.paidAt).toLocaleString()}</TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => downloadPaymentReceipt(p.id).catch((e: Error) => toast.error(e.message || 'Failed to download receipt'))}
                        title="Download receipt"
                      >
                        <Download className="h-4 w-4" />
                      </Button>
                      {mayReverse && !isReversal(p) && !p.reversal ? (
                        <Button variant="ghost" size="sm" onClick={() => { setReversing(reversing === p.id ? null : p.id); setReason(''); }} title="Reverse this payment">
                          <Undo2 className="h-4 w-4 text-destructive" />
                        </Button>
                      ) : null}
                    </div>
                  </TableCell>
                </TableRow>
                {reversing === p.id ? (
                  <TableRow key={`${p.id}-reverse`}>
                    <TableCell colSpan={8} className="bg-muted/40">
                      <div className="flex flex-wrap items-center gap-3 py-1">
                        <span className="text-sm">Reverse {p.receiptNumber} ({fmt(p.amount)})?</span>
                        <Input className="w-72" placeholder="Reason (required)" value={reason} onChange={(e) => setReason(e.target.value)} />
                        <Button size="sm" variant="destructive" onClick={() => reverse.mutate(p.id)} disabled={reverse.isPending || reason.trim().length < 3}>
                          Reverse payment
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setReversing(null)}>Cancel</Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : null}
              </Fragment>
            ))}
          </TableShell>
        </div>
        <Pager {...paging.pagerProps(meta?.total ?? 0)} />
      </CardShell>
    </div>
  );
}
