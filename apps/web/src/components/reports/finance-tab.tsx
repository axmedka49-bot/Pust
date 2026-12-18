'use client';

import { useQuery } from '@tanstack/react-query';
import { Banknote, CircleDollarSign, FileText, PiggyBank } from 'lucide-react';
import { financeReport } from '@/lib/reports-api';
import { Bar, CardShell, ExportButtons, fmt, num, ReportError, ReportLoading, Row, Stat, TitleCase } from './shared';

export function FinanceTab() {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['report-finance'],
    queryFn: financeReport,
  });

  if (isLoading) return <ReportLoading />;
  if (isError || !data) return <ReportError message={(error as Error)?.message} />;

  const maxBilled = Math.max(...data.byFeeType.map((r) => r.billed), 1);

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <ExportButtons kind="finance" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={<FileText className="h-4 w-4" />} label="Invoiced" value={fmt(data.totalBilled)} />
        <Stat icon={<Banknote className="h-4 w-4" />} label="Collected" value={fmt(data.totalCollected)} tone="text-emerald-600" />
        <Stat icon={<CircleDollarSign className="h-4 w-4" />} label="Still owed" value={fmt(data.totalOutstanding)} tone="text-destructive" />
        <Stat icon={<PiggyBank className="h-4 w-4" />} label="Collection rate" value={`${data.collectionRate}%`} sub={`${num(data.totalInvoices)} invoices`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <CardShell title="Invoiced vs collected" description="For each kind of fee." icon={<CircleDollarSign className="h-5 w-5" />}>
          <div className="space-y-4">
            {data.byFeeType.map((r) => (
              <div key={r.feeType}>
                <div className="mb-1 flex items-center justify-between text-sm">
                  <span className="font-medium">{TitleCase(r.feeType)}</span>
                  <span className="text-muted-foreground">{fmt(r.billed)} · {fmt(r.collected)} collected</span>
                </div>
                <Bar value={r.billed} max={maxBilled} tone="bg-primary" />
                <div className="mt-1 text-xs text-muted-foreground">
                  Still owed: {fmt(r.outstanding)}
                </div>
              </div>
            ))}
          </div>
        </CardShell>

        <CardShell title="Invoice status" description="How many invoices are paid, partly paid or late." icon={<FileText className="h-5 w-5" />}>
          <dl className="space-y-2 text-sm">
            <Row k="Total invoices" v={num(data.totalInvoices)} />
            <Row k="Paid" v={num(data.paidCount)} />
            <Row k="Partially paid" v={num(data.partialCount)} />
            <Row k="Pending" v={num(data.pendingCount)} />
            <Row k="Overdue" v={num(data.overdueCount)} tone="text-destructive" />
            <Row k="Collection rate" v={`${data.collectionRate}%`} />
          </dl>
        </CardShell>
      </div>
    </div>
  );
}
