'use client';

import { currencySymbol } from '@/lib/currency';
import { useQuery } from '@tanstack/react-query';
import { Banknote, CircleDollarSign, FileText, PiggyBank } from 'lucide-react';
import { financeReport, revenueReport } from '@/lib/reports-api';
import { DonutChart, TrendChart } from '@/components/reports/charts';
import { BarList, DashCard, DashLoading, Stat } from './shared';

const fmt = (n: number) => `${currencySymbol()}${n.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

export function FinanceDashboard() {
  const finance = useQuery({ queryKey: ['dash-finance'], queryFn: financeReport });
  const revenue = useQuery({ queryKey: ['dash-revenue'], queryFn: revenueReport });

  if (finance.isLoading || revenue.isLoading) return <DashLoading />;
  const err = finance.error ?? revenue.error;
  if (err || !finance.data || !revenue.data) {
    return <p className="text-sm text-destructive">Failed to load dashboard. {(err as Error)?.message}</p>;
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={<FileText className="h-4 w-4" />} label="Invoiced" value={fmt(finance.data.totalBilled)} />
        <Stat icon={<Banknote className="h-4 w-4" />} label="Collected" value={fmt(finance.data.totalCollected)} tone="text-emerald-600" />
        <Stat icon={<CircleDollarSign className="h-4 w-4" />} label="Still owed" value={fmt(finance.data.totalOutstanding)} tone="text-destructive" />
        <Stat icon={<PiggyBank className="h-4 w-4" />} label="Collection rate" value={`${finance.data.collectionRate}%`} sub={`${finance.data.totalInvoices} invoices`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <DashCard title="Invoiced vs collected" description="For each kind of fee." className="lg:col-span-2">
          <BarList
            rows={finance.data.byFeeType.map((f) => ({
              label: f.feeType,
              value: f.billed,
              tone: 'bg-primary',
            }))}
          />
        </DashCard>
        <DashCard title="Invoice status" description="Invoices per status.">
          <DonutChart data={finance.data.byStatus.map((s) => ({ name: s.status, value: s.invoices }))} />
        </DashCard>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <DashCard title="Monthly collections" description="Invoiced vs collected each month.">
          <TrendChart
            data={revenue.data.monthly.map((m) => ({ label: m.label, billed: m.billed, collected: m.collected }))}
            keys={[
              { dataKey: 'billed', name: 'Invoiced' },
              { dataKey: 'collected', name: 'Collected' },
            ]}
            colors={['#94a3b8', '#10b981']}
            height={260}
          />
        </DashCard>
        <DashCard title="Unpaid invoices by age" description="How long each unpaid amount has been owed.">
          <BarList
            rows={revenue.data.outstandingAging.map((a) => ({
              label: a.bucket,
              value: Math.round(a.amount),
              tone: 'bg-destructive',
            }))}
          />
        </DashCard>
      </div>
    </div>
  );
}