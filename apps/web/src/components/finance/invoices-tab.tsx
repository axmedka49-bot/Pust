'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, CircleDollarSign, Eye, Receipt, Search } from 'lucide-react';
import {
  cancelInvoice,
  listInvoices,
  type FeeType,
  type Invoice,
} from '@/lib/finance-api';
import { StudentFilters, NO_FILTER, filterParams, type StudentFilter } from './student-filters';
import { PayForm } from './pay-form';
import { InstallmentPanel } from './installment-panel';
import { Pager, useServerPaging } from './pager';
import { RefundForm } from './refund-form';
import { WithdrawalsCard } from './withdrawals-card';
import { InvoicePreview } from './invoice-preview';
import { Permission } from '@university-erp/shared';
import { useAuth } from '@/lib/auth-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { StatusBadge, CardShell, TableShell, TitleCase, fmt, selectCls } from './shared';
import { TableRow, TableCell } from '@/components/ui/table';

const FEE_TYPES: FeeType[] = ['TUITION', 'REGISTRATION', 'ACCOMMODATION', 'LIBRARY', 'LAB', 'SPORTS', 'MEDICAL', 'OTHER'];

export function InvoicesTab() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [feeType, setFeeType] = useState('');
  const [who, setWho] = useState<StudentFilter>(NO_FILTER);
  const paging = useServerPaging('invoices', [search, status, feeType, who]);

  const [preview, setPreview] = useState<{ id: string; label: string } | null>(null);

  const list = useQuery({
    queryKey: ['finance-invoices', search, status, feeType, who, paging.page, paging.pageSize],
    queryFn: () => listInvoices({ search: search || undefined, status: status as never || undefined, feeType: feeType as never || undefined, ...filterParams(who), page: paging.page, limit: paging.pageSize }),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['finance-invoices'] });
    qc.invalidateQueries({ queryKey: ['finance-summary'] });
  };

  const cancel = useMutation({ mutationFn: cancelInvoice, onSuccess: invalidate });

  return (
    <div className="space-y-6">
      <WithdrawalsCard />
      <CardShell
        title="Invoices"
        icon={<Receipt className="h-5 w-5" />}
        filters={
        <>
            <StudentFilters value={who} onChange={setWho} />
            <div className="relative order-first min-w-56 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input placeholder="Search name, ID, invoice no…" value={search} onChange={(e) => setSearch(e.target.value)} className="w-full pl-9" />
            </div>
            <select value={status} onChange={(e) => setStatus(e.target.value)} className={selectCls}>
              <option value="">All statuses</option>
              <option value="PENDING">Pending</option>
              <option value="PARTIALLY_PAID">Partially paid</option>
              <option value="PAID">Paid</option>
              <option value="OVERDUE">Overdue</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
            <select value={feeType} onChange={(e) => setFeeType(e.target.value)} className={selectCls}>
              <option value="">All types</option>
              {FEE_TYPES.map((t) => (
                <option key={t} value={t}>{TitleCase(t)}</option>
              ))}
            </select>
          </>
      }
      >
        <div className="overflow-x-auto">
          <TableShell loading={list.isLoading} error={list.error as Error} headers={['Student', 'Item', 'Amount', 'Paid', 'Due date', 'Status', 'Actions']}>
            {(list.data?.data ?? []).map((inv: Invoice) => (
              <InvoiceRow key={inv.id} inv={inv} onPay={() => invalidate()} cancel={cancel} onPreview={() => setPreview({ id: inv.id, label: `${inv.item} - ${inv.studentProfile.user.firstName} ${inv.studentProfile.user.lastName}` })} />
            ))}
          </TableShell>
        </div>
        <Pager {...paging.pagerProps(list.data?.meta.total ?? 0)} />
      </CardShell>
      <InvoicePreview invoiceId={preview?.id ?? null} label={preview?.label ?? ''} onClose={() => setPreview(null)} />
    </div>
  );
}

function InvoiceRow({ inv, onPay, onPreview, cancel }: { inv: Invoice; onPay: () => void; onPreview: () => void; cancel: { mutate: (id: string) => void; isPending: boolean } }) {
  const [open, setOpen] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const mayRecord = (useAuth().user?.permissions ?? []).includes(Permission.RECORD_PAYMENTS);
  const outstanding = inv.amount - inv.paidAmount;
  const canPay = mayRecord && inv.status !== 'CANCELLED' && outstanding > 0;
  const mayRefund = (useAuth().user?.permissions ?? []).includes(Permission.REVERSE_PAYMENTS) && inv.status !== 'CANCELLED' && inv.paidAmount > 0;
  const [refunding, setRefunding] = useState(false);

  return (
    <>
      <TableRow key={inv.id}>
        <TableCell>
          <div className="text-sm font-medium">{inv.studentProfile.user.firstName} {inv.studentProfile.user.lastName}</div>
          <div className="text-xs text-muted-foreground font-mono">{inv.studentProfile.studentId}</div>
        </TableCell>
        <TableCell>
          <div className="text-sm font-medium">{inv.item}</div>
          <div className="font-mono text-xs text-muted-foreground">{inv.number}</div>
          {inv.feeType && <div className="text-xs text-muted-foreground">{TitleCase(inv.feeType)}</div>}
        </TableCell>
        <TableCell className="text-sm">
          {fmt(inv.amount)}
          {inv.installments?.length ? <div className="text-xs text-muted-foreground">{inv.installments.length} installments</div> : null}
          {inv.discountAmount + inv.scholarshipAmount > 0 ? (
            <div className="text-xs text-emerald-600">-{fmt(inv.discountAmount + inv.scholarshipAmount)} aid</div>
          ) : null}
        </TableCell>
        <TableCell className="text-sm">{fmt(inv.paidAmount)}</TableCell>
        <TableCell className="text-sm">{inv.dueDate ? new Date(inv.dueDate).toLocaleDateString() : '—'}</TableCell>
        <TableCell><StatusBadge status={inv.status} /></TableCell>
        <TableCell>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="sm" onClick={onPreview} title="Preview, print or download">
              <Eye className="h-4 w-4" /> Preview
            </Button>
            {canPay ? (
              <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
                <CircleDollarSign className="h-4 w-4" /> Pay
              </Button>
            ) : null}
            {mayRefund ? (
              <Button variant="ghost" size="sm" onClick={() => setRefunding((v) => !v)} title="Cancel and give money back as credit">
                {refunding ? 'Close' : 'Refund'}
              </Button>
            ) : null}
            {mayRecord && inv.status !== 'PAID' && inv.status !== 'CANCELLED' && inv.paidAmount <= 0 ? (
              <Button variant="ghost" size="sm" onClick={() => setConfirmCancel(true)} disabled={cancel.isPending} title="Cancel invoice">
                <Ban className="h-4 w-4 text-destructive" />
              </Button>
            ) : null}
          </div>
        </TableCell>
      </TableRow>
      {refunding && mayRefund ? (
        <TableRow>
          <TableCell colSpan={7} className="bg-muted/40">
            <RefundForm invoiceId={inv.id} paid={inv.paidAmount} onDone={() => setRefunding(false)} />
          </TableCell>
        </TableRow>
      ) : null}
      <Dialog open={open && canPay} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Record payment</DialogTitle>
            <DialogDescription>
              {inv.studentProfile.user.firstName} {inv.studentProfile.user.lastName} · {inv.item} ({inv.number}) · balance {fmt(outstanding)}
            </DialogDescription>
          </DialogHeader>
          <PayForm inv={inv} onDone={() => { setOpen(false); onPay(); }} />
          <InstallmentPanel inv={inv} />
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={confirmCancel}
        title="Cancel this invoice?"
        description={`${inv.item} (${inv.number}) for ${inv.studentProfile.user.firstName} ${inv.studentProfile.user.lastName} will be cancelled. This cannot be undone.`}
        confirmLabel="Yes, cancel invoice"
        cancelLabel="No, keep it"
        pending={cancel.isPending}
        onClose={() => setConfirmCancel(false)}
        onConfirm={() => { cancel.mutate(inv.id); setConfirmCancel(false); }}
      />
    </>
  );
}