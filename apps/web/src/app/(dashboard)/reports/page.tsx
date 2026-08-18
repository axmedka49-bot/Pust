'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { PageHeading } from '@/components/page-heading';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AdmissionsTab } from '@/components/reports/admissions-tab';
import { StudentsTab } from '@/components/reports/students-tab';
import { AttendanceTab } from '@/components/reports/attendance-tab';
import { FinanceTab } from '@/components/reports/finance-tab';
import { RevenueTab } from '@/components/reports/revenue-tab';
import { HrTab } from '@/components/reports/hr-tab';
import { AcademicsTab } from '@/components/reports/academics-tab';
import { FacultyTab } from '@/components/reports/faculty-tab';

const TABS = [
  { value: 'admissions', label: 'Admissions' },
  { value: 'students', label: 'Students' },
  { value: 'attendance', label: 'Attendance' },
  { value: 'finance', label: 'Finance' },
  { value: 'revenue', label: 'Revenue' },
  { value: 'hr', label: 'HR' },
  { value: 'academics', label: 'Academics' },
  { value: 'faculty', label: 'Faculty' },
];

export default function ReportsPage() {
  return (
    <Suspense fallback={<div className="h-10 w-full animate-pulse rounded-md bg-muted" />}>
      <ReportsHub />
    </Suspense>
  );
}

function ReportsHub() {
  const sp = useSearchParams();
  const [tab, setTab] = useState(sp.get('tab') ?? 'admissions');

  return (
    <div className="space-y-6">
      <PageHeading
        title="Reports"
        description="Executive dashboards and analytics exports across the institution."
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

        <TabsContent value="admissions">
          <AdmissionsTab />
        </TabsContent>
        <TabsContent value="students">
          <StudentsTab />
        </TabsContent>
        <TabsContent value="attendance">
          <AttendanceTab />
        </TabsContent>
        <TabsContent value="finance">
          <FinanceTab />
        </TabsContent>
        <TabsContent value="revenue">
          <RevenueTab />
        </TabsContent>
        <TabsContent value="hr">
          <HrTab />
        </TabsContent>
        <TabsContent value="academics">
          <AcademicsTab />
        </TabsContent>
        <TabsContent value="faculty">
          <FacultyTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
