'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, CircleDollarSign, Loader2, Plus, Receipt, Search } from 'lucide-react';
import {
  cancelInvoice,
  createInvoice,
  listInvoices,
  recordPayment,
  type FeeType,
  type Invoice,
} from '@/lib/finance-api';
import { listStudents } from '@/lib/students-api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { StatusBadge, CardShell, TableShell, TitleCase, fmt, selectCls } from './shared';
import { TableRow, TableCell } from '@/components/ui/table';

const FEE_TYPES: FeeType[] = ['TUITION', 'REGISTRATION', 'ACCOMMODATION', 'LIBRARY', 'LAB', 'SPORTS', 'MEDICAL', 'OTHER'];

export function InvoicesTab() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [feeType, setFeeType] = useState('');

  const [studentId, setStudentId] = useState('');
  const [item, setItem] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [type, setType] = useState<FeeType>('TUITION');

  const list = useQuery({
    queryKey: ['finance-invoices', search, status, feeType],
    queryFn: () => listInvoices({ search: search || undefined, status: status as never || undefined, feeType: feeType as never || undefined, limit: 100 }),
  });
  const students = useQuery({
    queryKey: ['finance-invoice-students'],
    queryFn: () => listStudents({ limit: 1000 }).then((r) => r.data),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['finance-invoices'] });
    qc.invalidateQueries({ queryKey: ['finance-summary'] });
  };

  const create = useMutation({
    mutationFn: () =>
      createInvoice({
        studentProfileId: studentId,
        item,
        description: description || undefined,
        amount: Number(amount),
        feeType: type,
        dueDate: dueDate || undefined,
      }),
    onSuccess: () => {
      setStudentId('');
      setItem('');
      setDescription('');
      setAmount('');
      setDueDate('');
      invalidate();
    },
  });

  const cancel = useMutation({ mutationFn: cancelInvoice, onSuccess: invalidate });

  return (
    <div className="space-y-6">
      <CardShell
        title="Issue invoice"
        description="Create an ad-hoc invoice for a student (lab fees, fines, arrears…)."
        icon={<Plus className="h-5 w-5" />}
      >
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
          <div className="space-y-1.5">
            <Label>Student</Label>
            <select value={studentId} onChange={(e) => setStudentId(e.target.value)} className={selectCls}>
              <option value="">Select student…</option>
              {(students.data ?? []).map((s) => (
                <option key={s.id} value={s.id}>{s.user.firstName} {s.user.lastName} ({s.studentId})</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label>Item</Label>
            <Input placeholder="IT Lab Fee" value={item} onChange={(e) => setItem(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Type</Label>
            <select value={type} onChange={(e) => setType(e.target.value as FeeType)} className={selectCls}>
              {FEE_TYPES.map((t) => (
                <option key={t} value={t}>{TitleCase(t)}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label>Amount</Label>
            <Input type="number" min="0" placeholder="300" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Due date</Label>
            <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Input placeholder="Description (optional)" value={description} onChange={(e) => setDescription(e.target.value)} className="max-w-md" />
          <Button size="sm" onClick={() => create.mutate()} disabled={create.isPending || !studentId || !item || !amount}>
            {create.isPending ? 'Issuing…' : 'Issue invoice'}
          </Button>
          {create.isError ? <span className="text-sm text-destructive">{(create.error as Error).message}</span> : null}
        </div>
      </CardShell>

      <CardShell
        title="Invoices"
        icon={<Receipt className="h-5 w-5" />}
        action={
          <div className="flex gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input placeholder="Search…" value={search} onChange={(e) => setSearch(e.target.value)} className="w-44 pl-9" />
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
          </div>
        }
      >
        <div className="overflow-x-auto">
          <TableShell loading={list.isLoading} error={list.error as Error} headers={['Student', 'Item', 'Amount', 'Paid', 'Due date', 'Status', 'Actions']}>
            {(list.data?.data ?? []).map((inv: Invoice) => (
              <InvoiceRow key={inv.id} inv={inv} onPay={() => invalidate()} cancel={cancel} />
            ))}
          </TableShell>
        </div>
      </CardShell>
    </div>
  );
}

function InvoiceRow({ inv, onPay, cancel }: { inv: Invoice; onPay: () => void; cancel: { mutate: (id: string) => void; isPending: boolean } }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('CARD');

  const outstanding = inv.amount - inv.paidAmount;
  const canPay = inv.status !== 'CANCELLED' && outstanding > 0;

  const pay = useMutation({
    mutationFn: () => recordPayment(inv.id, { amount: Number(amount), method: method as 'CARD' }),
    onSuccess: () => {
      setOpen(false);
      setAmount('');
      qc.invalidateQueries({ queryKey: ['finance-invoices'] });
      qc.invalidateQueries({ queryKey: ['finance-summary'] });
      onPay();
    },
  });

  return (
    <>
      <TableRow key={inv.id}>
        <TableCell>
          <div className="text-sm font-medium">{inv.studentProfile.user.firstName} {inv.studentProfile.user.lastName}</div>
          <div className="text-xs text-muted-foreground font-mono">{inv.studentProfile.studentId}</div>
        </TableCell>
        <TableCell>
          <div className="text-sm font-medium">{inv.item}</div>
          {inv.feeType && <div className="text-xs text-muted-foreground">{TitleCase(inv.feeType)}</div>}
        </TableCell>
        <TableCell className="text-sm">{fmt(inv.amount)}</TableCell>
        <TableCell className="text-sm">{fmt(inv.paidAmount)}</TableCell>
        <TableCell className="text-sm">{inv.dueDate ? new Date(inv.dueDate).toLocaleDateString() : '—'}</TableCell>
        <TableCell><StatusBadge status={inv.status} /></TableCell>
        <TableCell>
          {canPay ? (
            <div className="flex items-center gap-1">
              <Button variant="outline" size="sm" onClick={() => setOpen((v) => !v)}>
                <CircleDollarSign className="h-4 w-4" /> {open ? 'Close' : 'Pay'}
              </Button>
              {inv.status !== 'PAID' ? (
                <Button variant="ghost" size="sm" onClick={() => cancel.mutate(inv.id)} disabled={cancel.isPending}>
                  <Ban className="h-4 w-4 text-destructive" />
                </Button>
              ) : null}
            </div>
          ) : (
            <span className="text-xs text-muted-foreground">—</span>
          )}
        </TableCell>
      </TableRow>
      {open && canPay ? (
        <TableRow>
          <TableCell colSpan={7} className="bg-muted/40">
            <div className="flex flex-wrap items-end gap-3 py-1">
              <div className="space-y-1">
                <Label>Amount (outstanding {fmt(outstanding)})</Label>
                <Input type="number" min="0.01" max={outstanding} className="w-40" value={amount} onChange={(e) => setAmount(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Method</Label>
                <select value={method} onChange={(e) => setMethod(e.target.value)} className={selectCls}>
                  <option value="CARD">Card</option>
                  <option value="BANK_TRANSFER">Bank transfer</option>
                  <option value="MOBILE_MONEY">Mobile money</option>
                  <option value="CHEQUE">Cheque</option>
                  <option value="SCHOLARSHIP">Scholarship</option>
                </select>
              </div>
              <Button size="sm" onClick={() => pay.mutate()} disabled={pay.isPending || !amount || Number(amount) <= 0 || Number(amount) > outstanding + 0.001}>
                {pay.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CircleDollarSign className="h-4 w-4" />}
                Record payment
              </Button>
              {pay.isError ? <span className="text-sm text-destructive">{(pay.error as Error).message}</span> : null}
            </div>
          </TableCell>
        </TableRow>
      ) : null}
    </>
  );
}