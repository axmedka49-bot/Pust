'use client';

import { useQuery } from '@tanstack/react-query';
import { BarChart3, PieChart, PiggyBank, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import { financialReports } from '@/lib/finance-api';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { CardShell, TitleCase, fmt } from './shared';

function Stat({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value?: string; tone?: string }) {
  return (
    <Card>
      <CardContent className="p-6">
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          {icon} {label}
        </p>
        <p className={`mt-2 text-2xl font-semibold ${tone ?? ''}`}>{value ?? '—'}</p>
      </CardContent>
    </Card>
  );
}

function Bar({ value, max, tone }: { value: number; max: number; tone: string }) {
  const pct = max > 0 ? Math.max(4, Math.round((value / max) * 100)) : 0;
  return (
    <div className="h-2 w-full rounded-full bg-muted">
      <div className={`h-2 rounded-full ${tone}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function ReportsTab() {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['finance-reports'],
    queryFn: financialReports,
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24" />
        <Skeleton className="h-64" />
        <Skeleton className="h-64" />
      </div>
    );
  }
  if (isError || !data) {
    return <p className="text-sm text-destructive">Failed to load reports. {(error as Error)?.message}</p>;
  }

  const maxRevenue = Math.max(...data.revenue.rows.map((r) => r.billed), 1);
  const maxExpense = Math.max(...data.expenses.rows.map((r) => r.budgeted), 1);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={<Wallet className="h-4 w-4" />} label="Collected (income)" value={fmt(data.summary.totalCollected)} tone="text-emerald-600" />
        <Stat icon={<TrendingDown className="h-4 w-4" />} label="Expenses paid" value={fmt(data.expenses.paid)} tone="text-destructive" />
        <Stat icon={<PiggyBank className="h-4 w-4" />} label="Net income" value={fmt(data.netIncome)} tone={data.netIncome >= 0 ? 'text-emerald-600' : 'text-destructive'} />
        <Stat icon={<TrendingUp className="h-4 w-4" />} label="Outstanding receivables" value={fmt(data.summary.totalOutstanding)} tone="text-destructive" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <CardShell title="Revenue by fee type" description="Billed vs collected, split by fee category." icon={<BarChart3 className="h-5 w-5" />}>
          <div className="space-y-4">
            {data.revenue.rows.map((r) => (
              <div key={r.feeType}>
                <div className="mb-1 flex items-center justify-between text-sm">
                  <span className="font-medium">{TitleCase(r.feeType)}</span>
                  <span className="text-muted-foreground">{fmt(r.billed)} · {fmt(r.collected)} collected</span>
                </div>
                <Bar value={r.billed} max={maxRevenue} tone="bg-primary" />
              </div>
            ))}
          </div>
        </CardShell>

        <CardShell title="Expenses by category" description="Recorded vs paid spending per category." icon={<PieChart className="h-5 w-5" />}>
          <div className="space-y-4">
            {data.expenses.rows.map((r) => (
              <div key={r.category}>
                <div className="mb-1 flex items-center justify-between text-sm">
                  <span className="font-medium">{TitleCase(r.category)}</span>
                  <span className="text-muted-foreground">{fmt(r.budgeted)} · {fmt(r.paid)} paid</span>
                </div>
                <Bar value={r.budgeted} max={maxExpense} tone="bg-destructive" />
              </div>
            ))}
          </div>
        </CardShell>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <CardShell title="Tuition summary" icon={<Wallet className="h-5 w-5" />}>
          <dl className="space-y-2 text-sm">
            <Row k="Billed" v={fmt(data.tuition.billed)} />
            <Row k="Discounts applied" v={`-${fmt(data.tuition.discounts)}`} tone="text-emerald-600" />
            <Row k="Scholarships applied" v={`-${fmt(data.tuition.scholarships)}`} tone="text-emerald-600" />
            <Row k="Net billed" v={fmt(data.tuition.net)} />
            <Row k="Collected" v={fmt(data.tuition.collected)} />
            <Row k="Active scholarships" v={String(data.activeScholarships)} />
            <Row k="Active discounts" v={String(data.activeDiscounts)} />
          </dl>
        </CardShell>

        <CardShell title="Payroll summary" icon={<TrendingDown className="h-5 w-5" />}>
          <dl className="space-y-2 text-sm">
            <Row k="Runs created" v={String(data.payroll.totalRuns)} />
            <Row k="Runs paid" v={String(data.payroll.paidRuns)} />
            <Row k="Gross payroll" v={fmt(data.payroll.totalGross)} />
            <Row k="Deductions" v={`-${fmt(data.payroll.totalDeductions)}`} />
            <Row k="Net payroll" v={fmt(data.payroll.totalNet)} />
            <Row k="Net paid out" v={fmt(data.payroll.paidNet)} />
          </dl>
        </CardShell>

        <CardShell title="Receivables" icon={<TrendingUp className="h-5 w-5" />}>
          <dl className="space-y-2 text-sm">
            <Row k="Total invoices" v={String(data.summary.totalInvoices)} />
            <Row k="Paid" v={String(data.summary.paidCount)} />
            <Row k="Partially paid" v={String(data.summary.partialCount)} />
            <Row k="Pending" v={String(data.summary.pendingCount)} />
            <Row k="Overdue" v={String(data.summary.overdueCount)} tone="text-destructive" />
            <Row k="Collection rate" v={`${data.summary.totalBilled > 0 ? Math.round((data.summary.totalCollected / data.summary.totalBilled) * 100) : 0}%`} />
          </dl>
        </CardShell>
      </div>
    </div>
  );
}

function Row({ k, v, tone }: { k: string; v: string; tone?: string }) {
  return (
    <div className="flex items-center justify-between border-b border-border/50 pb-1 last:border-0">
      <dt className="text-muted-foreground">{k}</dt>
      <dd className={`font-medium ${tone ?? ''}`}>{v}</dd>
    </div>
  );
}