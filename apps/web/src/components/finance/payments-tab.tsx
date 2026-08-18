'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, Search, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { listPayments, downloadPaymentReceipt } from '@/lib/finance-api';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { CardShell, TableShell, TitleCase, fmt, selectCls } from './shared';
import { TableRow, TableCell } from '@/components/ui/table';

export function PaymentsTab() {
  const [search, setSearch] = useState('');
  const [method, setMethod] = useState('');
  const [page, setPage] = useState(1);

  const list = useQuery({
    queryKey: ['finance-payments', search, method, page],
    queryFn: () => listPayments({ search: search || undefined, method: method || undefined, page, limit: 50 }),
  });

  const meta = list.data?.meta;

  return (
    <CardShell
      title="Payments"
      description="All payments received against invoices, newest first."
      icon={<Wallet className="h-5 w-5" />}
      action={
        <div className="flex gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input placeholder="Search ref, student, invoice…" value={search} onChange={(e) => setSearch(e.target.value)} className="w-56 pl-9" />
          </div>
          <select value={method} onChange={(e) => setMethod(e.target.value)} className={selectCls}>
            <option value="">All methods</option>
            <option value="CARD">Card</option>
            <option value="BANK_TRANSFER">Bank transfer</option>
            <option value="MOBILE_MONEY">Mobile money</option>
            <option value="CHEQUE">Cheque</option>
            <option value="SCHOLARSHIP">Scholarship</option>
          </select>
        </div>
      }
    >
      <div className="overflow-x-auto">
        <TableShell loading={list.isLoading} error={list.error as Error} headers={['Student', 'Invoice', 'Method', 'Reference', 'Amount', 'Paid at', ''] as any}>
          {(list.data?.data ?? []).map((p) => (
            <TableRow key={p.id}>
              <TableCell>
                <div className="text-sm font-medium">{p.invoice.studentProfile.user.firstName} {p.invoice.studentProfile.user.lastName}</div>
                <div className="text-xs text-muted-foreground font-mono">{p.invoice.studentProfile.studentId}</div>
              </TableCell>
              <TableCell className="text-sm">{p.invoice.item}</TableCell>
              <TableCell className="text-sm">{TitleCase(p.method)}</TableCell>
              <TableCell className="text-sm font-mono">{p.ref ?? '—'}</TableCell>
              <TableCell className="text-sm font-medium">{fmt(p.amount)}</TableCell>
              <TableCell className="text-sm text-muted-foreground">{new Date(p.paidAt).toLocaleString()}</TableCell>
              <TableCell className="text-right">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    downloadPaymentReceipt(p.id).catch((e: Error) => toast.error(e.message || 'Failed to download receipt'))
                  }
                  title="Download receipt"
                >
                  <Download className="h-4 w-4" />
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableShell>
      </div>
      {meta && meta.totalPages > 1 ? (
        <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
          <span>Page {meta.page} of {meta.totalPages} · {meta.total} payments</span>
          <div className="flex gap-2">
            <button className="rounded-md border px-3 py-1 disabled:opacity-40" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Prev</button>
            <button className="rounded-md border px-3 py-1 disabled:opacity-40" disabled={page >= meta.totalPages} onClick={() => setPage((p) => p + 1)}>Next</button>
          </div>
        </div>
      ) : null}
    </CardShell>
  );
}