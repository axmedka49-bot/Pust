'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { financeSummary } from '@/lib/finance-api';
import { PageHeading } from '@/components/page-heading';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { FeeStructureTab } from '@/components/finance/fee-structure-tab';
import { TuitionTab } from '@/components/finance/tuition-tab';
import { InvoicesTab } from '@/components/finance/invoices-tab';
import { PaymentsTab } from '@/components/finance/payments-tab';
import { ScholarshipsTab } from '@/components/finance/scholarships-tab';
import { DiscountsTab } from '@/components/finance/discounts-tab';
import { PayrollTab } from '@/components/finance/payroll-tab';
import { ExpensesTab } from '@/components/finance/expenses-tab';
import { ReportsTab } from '@/components/finance/reports-tab';
import { fmt } from '@/components/finance/shared';

const TABS = [
  { value: 'fee-structure', label: 'Fee Structure' },
  { value: 'tuition', label: 'Tuition' },
  { value: 'invoices', label: 'Invoices' },
  { value: 'payments', label: 'Payments' },
  { value: 'scholarships', label: 'Scholarships' },
  { value: 'discounts', label: 'Discounts' },
  { value: 'payroll', label: 'Payroll' },
  { value: 'expenses', label: 'Expenses' },
  { value: 'reports', label: 'Financial Reports' },
];

function Stat({ label, value, tone }: { label: string; value?: string; tone?: string }) {
  return (
    <Card>
      <CardContent className="p-6">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className={`mt-2 text-2xl font-semibold ${tone ?? ''}`}>{value ?? '—'}</p>
      </CardContent>
    </Card>
  );
}

export default function FinancePage() {
  return (
    <Suspense fallback={<div className="h-10 w-full animate-pulse rounded-md bg-muted" />}>
      <FinanceHub />
    </Suspense>
  );
}

function FinanceHub() {
  const sp = useSearchParams();
  const [tab, setTab] = useState(sp.get('tab') ?? 'fee-structure');

  const summary = useQuery({ queryKey: ['finance-summary'], queryFn: financeSummary });

  return (
    <div className="space-y-6">
      <PageHeading
        title="Finance"
        description="Fee structures, tuition, invoices, payments, scholarships, discounts, payroll, expenses and reports."
        backHref="/dashboard"
        backLabel="Dashboard"
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Total billed" value={summary.data ? fmt(summary.data.totalBilled) : undefined} />
        <Stat label="Collected" value={summary.data ? fmt(summary.data.totalCollected) : undefined} tone="text-emerald-600" />
        <Stat label="Outstanding" value={summary.data ? fmt(summary.data.totalOutstanding) : undefined} tone="text-destructive" />
        <Stat label="Overdue invoices" value={summary.data ? String(summary.data.overdueCount) : undefined} tone="text-destructive" />
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <div className="overflow-x-auto rounded-lg border bg-muted p-1">
          <TabsList className="w-max">
            {TABS.map((t) => (
              <TabsTrigger key={t.value} value={t.value}>
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        <TabsContent value="fee-structure">
          <FeeStructureTab />
        </TabsContent>
        <TabsContent value="tuition">
          <TuitionTab />
        </TabsContent>
        <TabsContent value="invoices">
          <InvoicesTab />
        </TabsContent>
        <TabsContent value="payments">
          <PaymentsTab />
        </TabsContent>
        <TabsContent value="scholarships">
          <ScholarshipsTab />
        </TabsContent>
        <TabsContent value="discounts">
          <DiscountsTab />
        </TabsContent>
        <TabsContent value="payroll">
          <PayrollTab />
        </TabsContent>
        <TabsContent value="expenses">
          <ExpensesTab />
        </TabsContent>
        <TabsContent value="reports">
          <ReportsTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}