'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { financeSummary } from '@/lib/finance-api';
import { PageHeading } from '@/components/page-heading';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { BillingTab } from '@/components/finance/billing-tab';
import { AidTab } from '@/components/finance/aid-tab';
import { ClearanceTab } from '@/components/finance/clearance-tab';
import { FeeStructureTab } from '@/components/finance/fee-structure-tab';
import { ExpensesTab } from '@/components/finance/expenses-tab';
import { FinanceReportsTab } from '@/components/finance/finance-reports-tab';
import { fmt } from '@/components/finance/shared';

const TABS = [
  { value: 'billing', label: 'Invoices & Payments' },
  { value: 'aid', label: 'Scholarships & Discounts' },
  { value: 'clearance', label: 'Clearance' },
  { value: 'expenses', label: 'Expenses' },
  { value: 'reports', label: 'Financial Reports' },
  { value: 'fee-structure', label: 'Fee Structure' },
];

/** Older links used one tab per page; they now land on the merged tab. */
const LEGACY: Record<string, string> = {
  invoices: 'billing',
  payments: 'billing',
  tuition: 'billing',
  scholarships: 'aid',
  discounts: 'aid',
};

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
  const requested = sp.get('tab') ?? 'billing';
  const [tab, setTab] = useState(LEGACY[requested] ?? requested);

  const summary = useQuery({ queryKey: ['finance-summary'], queryFn: financeSummary });

  return (
    <div className="space-y-6">
      <PageHeading
        title="Finance"
        description="Invoices and payments, scholarships and discounts, clearance, expenses, reports and fee structures."
        backHref="/dashboard"
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Invoiced" value={summary.data ? fmt(summary.data.totalBilled) : undefined} />
        <Stat label="Collected" value={summary.data ? fmt(summary.data.totalCollected) : undefined} tone="text-emerald-600" />
        <Stat label="Still owed" value={summary.data ? fmt(summary.data.totalOutstanding) : undefined} tone="text-destructive" />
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

        <TabsContent value="billing">
          <BillingTab initial={requested === 'payments' ? 'payments' : 'invoices'} />
        </TabsContent>
        <TabsContent value="aid">
          <AidTab />
        </TabsContent>
        <TabsContent value="clearance">
          <ClearanceTab />
        </TabsContent>
        <TabsContent value="expenses">
          <ExpensesTab />
        </TabsContent>
        <TabsContent value="reports">
          <FinanceReportsTab />
        </TabsContent>
        <TabsContent value="fee-structure">
          <FeeStructureTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}