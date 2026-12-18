'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Plus, Receipt, X } from 'lucide-react';
import { Permission } from '@university-erp/shared';
import { useAuth } from '@/lib/auth-context';
import {
  createExpense,
  listExpenses,
  setExpenseStatus,
  type Expense,
  type ExpenseCategory,
  type ExpenseStatus,
} from '@/lib/finance-api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Pager, useServerPaging } from './pager';
import { StatusBadge, CardShell, TableShell, TitleCase, fmt, selectCls } from './shared';
import { TableRow, TableCell } from '@/components/ui/table';

const CATEGORIES: ExpenseCategory[] = ['SALARY', 'UTILITIES', 'RENT', 'SUPPLIES', 'TRANSPORT', 'MAINTENANCE', 'MARKETING', 'PROFESSIONAL_FEES', 'OTHER'];

export function ExpensesTab() {
  const qc = useQueryClient();
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');

  const [desc, setDesc] = useState('');
  const [amount, setAmount] = useState('');
  const [vendor, setVendor] = useState('');
  const [reference, setReference] = useState('');
  const [cat, setCat] = useState<ExpenseCategory>('OTHER');

  const paging = useServerPaging('expenses', [category, status]);
  const list = useQuery({
    queryKey: ['finance-expenses', category, status, paging.page, paging.pageSize],
    queryFn: () => listExpenses({ category: category || undefined, status: status || undefined, page: paging.page, limit: paging.pageSize }),
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ['finance-expenses'] });

  const create = useMutation({
    mutationFn: () =>
      createExpense({
        category: cat,
        description: desc,
        amount: Number(amount),
        vendor: vendor || undefined,
        reference: reference || undefined,
      }),
    onSuccess: () => {
      setDesc('');
      setAmount('');
      setVendor('');
      setReference('');
      invalidate();
    },
  });

  const canApprove = (useAuth().user?.permissions ?? []).includes(Permission.APPROVE_EXPENSES);
  const setStatusAction = useMutation({
    mutationFn: ({ id, st }: { id: string; st: ExpenseStatus }) => setExpenseStatus(id, st),
    onSuccess: invalidate,
  });

  return (
    <div className="space-y-6">
      <CardShell title="Record expense" description="Capture institutional spending for approvals and reporting." icon={<Plus className="h-5 w-5" />}>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="space-y-1.5">
            <Label>Category</Label>
            <select value={cat} onChange={(e) => setCat(e.target.value as ExpenseCategory)} className={selectCls}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{TitleCase(c)}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label>Description</Label>
            <Input placeholder="Electricity bill" value={desc} onChange={(e) => setDesc(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Amount</Label>
            <Input type="number" min="0" placeholder="1850" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Vendor</Label>
            <Input placeholder="Optional" value={vendor} onChange={(e) => setVendor(e.target.value)} />
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Input placeholder="Reference (optional)" value={reference} onChange={(e) => setReference(e.target.value)} className="max-w-sm" />
          <Button size="sm" onClick={() => create.mutate()} disabled={create.isPending || !desc || !amount}>
            {create.isPending ? 'Saving…' : 'Record expense'}
          </Button>
          {create.isError ? <span className="text-sm text-destructive">{(create.error as Error).message}</span> : null}
        </div>
      </CardShell>

      <CardShell
        title="Expenses"
        icon={<Receipt className="h-5 w-5" />}
        action={
          <div className="flex gap-2">
            <select value={category} onChange={(e) => setCategory(e.target.value)} className={selectCls}>
              <option value="">All categories</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{TitleCase(c)}</option>
              ))}
            </select>
            <select value={status} onChange={(e) => setStatus(e.target.value)} className={selectCls}>
              <option value="">All statuses</option>
              <option value="DRAFT">Draft</option>
              <option value="APPROVED">Approved</option>
              <option value="PAID">Paid</option>
              <option value="REJECTED">Rejected</option>
            </select>
          </div>
        }
      >
        <div className="overflow-x-auto">
          <TableShell loading={list.isLoading} error={list.error as Error} headers={['Description', 'Category', 'Vendor', 'Amount', 'Status', 'Actions']}>
            {(list.data?.data ?? []).map((e: Expense) => (
              <TableRow key={e.id}>
                <TableCell>
                  <div className="text-sm font-medium">{e.description}</div>
                  {e.reference && <div className="text-xs text-muted-foreground font-mono">{e.reference}</div>}
                </TableCell>
                <TableCell className="text-sm">{TitleCase(e.category)}</TableCell>
                <TableCell className="text-sm">{e.vendor ?? '—'}</TableCell>
                <TableCell className="text-sm font-medium">{fmt(e.amount)}</TableCell>
                <TableCell><StatusBadge status={e.status} /></TableCell>
                <TableCell>
                  <div className="flex items-center gap-1">
                    {!canApprove ? <span className="text-xs text-muted-foreground">—</span> : null}
                    {canApprove && e.status === 'DRAFT' && (
                      <Button variant="outline" size="sm" onClick={() => setStatusAction.mutate({ id: e.id, st: 'APPROVED' })}>
                        <Check className="h-4 w-4" /> Approve
                      </Button>
                    )}
                    {canApprove && e.status === 'APPROVED' && (
                      <Button variant="outline" size="sm" onClick={() => setStatusAction.mutate({ id: e.id, st: 'PAID' })}>
                        <Check className="h-4 w-4" /> Mark paid
                      </Button>
                    )}
                    {canApprove && (e.status === 'DRAFT' || e.status === 'APPROVED') && (
                      <Button variant="ghost" size="sm" onClick={() => setStatusAction.mutate({ id: e.id, st: 'REJECTED' })}>
                        <X className="h-4 w-4 text-destructive" />
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableShell>
        </div>
        <Pager {...paging.pagerProps(list.data?.meta.total ?? 0)} />
      </CardShell>
    </div>
  );
}