'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { PageHeading } from '@/components/page-heading';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { EmployeesTab } from '@/components/hr/employees-tab';
import { ContractsTab } from '@/components/hr/contracts-tab';
import { LeaveTab } from '@/components/hr/leave-tab';
import { PayrollTab } from '@/components/hr/payroll-tab';
import { PerformanceTab } from '@/components/hr/performance-tab';
import { RecruitmentTab } from '@/components/hr/recruitment-tab';

const TABS = [
  { value: 'employees', label: 'Employees' },
  { value: 'contracts', label: 'Contracts' },
  { value: 'leave', label: 'Leave' },
  { value: 'payroll', label: 'Payroll' },
  { value: 'performance', label: 'Performance' },
  { value: 'recruitment', label: 'Recruitment' },
];

export default function HrPage() {
  return (
    <Suspense fallback={<div className="h-10 w-full animate-pulse rounded-md bg-muted" />}>
      <HrHub />
    </Suspense>
  );
}

function HrHub() {
  const sp = useSearchParams();
  const [tab, setTab] = useState(sp.get('tab') ?? 'employees');

  return (
    <div className="space-y-6">
      <PageHeading
        title="HR & Payroll"
        description="Employees, contracts, leave, payroll, performance reviews and recruitment."
        backHref="/dashboard"
        backLabel="Dashboard"
      />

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

        <TabsContent value="employees">
          <EmployeesTab />
        </TabsContent>
        <TabsContent value="contracts">
          <ContractsTab />
        </TabsContent>
        <TabsContent value="leave">
          <LeaveTab />
        </TabsContent>
        <TabsContent value="payroll">
          <PayrollTab />
        </TabsContent>
        <TabsContent value="performance">
          <PerformanceTab />
        </TabsContent>
        <TabsContent value="recruitment">
          <RecruitmentTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
