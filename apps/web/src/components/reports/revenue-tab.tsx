'use client';

import { useQuery } from '@tanstack/react-query';
import { AreaChart, Banknote, CircleDollarSign, PiggyBank, Receipt } from 'lucide-react';
import { revenueReport } from '@/lib/reports-api';
import { Bar, CardShell, ExportButtons, fmt, ReportError, ReportLoading, Stat, TitleCase } from './shared';
import { TrendChart } from './charts';

export function RevenueTab() {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['report-revenue'],
    queryFn: revenueReport,
  });

  if (isLoading) return <ReportLoading />;
  if (isError || !data) return <ReportError message={(error as Error)?.message} />;

  const maxBilled = Math.max(...data.byFeeType.map((r) => r.billed), 1);
  const maxAging = Math.max(...data.outstandingAging.map((r) => r.amount), 1);

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <ExportButtons kind="revenue" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={<Receipt className="h-4 w-4" />} label="Invoiced" value={fmt(data.totalBilled)} />
        <Stat icon={<Banknote className="h-4 w-4" />} label="Collected" value={fmt(data.totalCollected)} tone="text-emerald-600" />
        <Stat icon={<CircleDollarSign className="h-4 w-4" />} label="Still owed" value={fmt(data.totalOutstanding)} tone="text-destructive" />
        <Stat icon={<PiggyBank className="h-4 w-4" />} label="Collection rate" value={`${data.collectionRate}%`} sub={`${data.totalPayments} payments`} />
      </div>

      <CardShell title="Revenue trend" description="Invoiced vs collected each month." icon={<AreaChart className="h-5 w-5" />}>
        <TrendChart
          data={data.monthly}
          keys={[
            { dataKey: 'billed', name: 'Billed' },
            { dataKey: 'collected', name: 'Collected' },
          ]}
          colors={['#2563eb', '#10b981']}
        />
      </CardShell>

      <div className="grid gap-6 lg:grid-cols-2">
        <CardShell title="Revenue by fee type" description="Invoiced and collected for each kind of fee." icon={<AreaChart className="h-5 w-5" />}>
          <div className="space-y-4">
            {data.byFeeType.map((r) => (
              <div key={r.feeType}>
                <div className="mb-1 flex items-center justify-between text-sm">
                  <span className="font-medium">{TitleCase(r.feeType)}</span>
                  <span className="text-muted-foreground">{fmt(r.billed)} · {fmt(r.collected)} collected</span>
                </div>
                <Bar value={r.billed} max={maxBilled} tone="bg-primary" />
              </div>
            ))}
          </div>
        </CardShell>

        <CardShell title="Outstanding ageing" description="How long invoices have been unpaid." icon={<CircleDollarSign className="h-5 w-5" />}>
          <div className="space-y-4">
            {data.outstandingAging.map((r) => (
              <div key={r.bucket}>
                <div className="mb-1 flex items-center justify-between text-sm">
                  <span className="font-medium">{r.bucket}</span>
                  <span className="text-muted-foreground">{fmt(r.amount)}</span>
                </div>
                <Bar value={r.amount} max={maxAging} tone="bg-destructive" />
              </div>
            ))}
          </div>
        </CardShell>
      </div>
    </div>
  );
}
