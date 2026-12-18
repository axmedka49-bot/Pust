'use client';

import { currencySymbol } from '@/lib/currency';
import { useQuery } from '@tanstack/react-query';
import { Award, CalendarCheck, Users, Wallet } from 'lucide-react';
import { admissionsReport, attendanceReport, financeReport, studentsReport } from '@/lib/reports-api';
import { DonutChart, LineTrendChart, TrendChart } from '@/components/reports/charts';
import { BarList, DashCard, DashLoading, Stat } from './shared';

const num = (n: number) => n.toLocaleString();

export function ExecutiveDashboard() {
  const students = useQuery({ queryKey: ['dash-students'], queryFn: studentsReport });
  const admissions = useQuery({ queryKey: ['dash-admissions'], queryFn: admissionsReport });
  const finance = useQuery({ queryKey: ['dash-finance'], queryFn: financeReport });
  const attendance = useQuery({ queryKey: ['dash-attendance'], queryFn: attendanceReport });

  if (students.isLoading || admissions.isLoading || finance.isLoading || attendance.isLoading) return <DashLoading />;
  const err = students.error ?? admissions.error ?? finance.error ?? attendance.error;
  if (err || !students.data || !admissions.data || !finance.data || !attendance.data) {
    return <p className="text-sm text-destructive">Failed to load dashboard. {(err as Error)?.message}</p>;
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={<Users className="h-4 w-4" />} label="Total students" value={num(students.data.total)} sub={`${students.data.active} active`} />
        <Stat icon={<Award className="h-4 w-4" />} label="Admission applications" value={num(admissions.data.total)} sub={`${admissions.data.conversionRate}% conversion`} />
        <Stat icon={<Wallet className="h-4 w-4" />} label="Fees collected" value={`${currencySymbol()}${finance.data.totalCollected.toLocaleString()}`} sub={`${finance.data.collectionRate}% collection rate`} tone="text-emerald-600" />
        <Stat icon={<CalendarCheck className="h-4 w-4" />} label="Attendance rate" value={`${attendance.data.presentPct}%`} sub={`${num(attendance.data.absent)} absent`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <DashCard title="Admissions trend" description="Applications per month." className="lg:col-span-2">
          <TrendChart
            data={admissions.data.byMonth.map((m) => ({ label: m.month, count: m.count }))}
            keys={[{ dataKey: 'count', name: 'Applications' }]}
            colors={['#2563eb']}
            height={250}
          />
        </DashCard>
        <DashCard title="Students by campus" description="Distribution across campuses.">
          <DonutChart data={students.data.byCampus.map((c) => ({ name: c.campus, value: c.count }))} />
        </DashCard>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <DashCard title="Students by programme" description="Current enrolment distribution.">
          <BarList rows={students.data.byProgram.map((p) => ({ label: p.program, value: p.count }))} />
        </DashCard>
        <DashCard title="Revenue by fee type" description="Invoiced for each kind of fee.">
          <BarList
            rows={finance.data.byFeeType.map((f) => ({
              label: f.feeType,
              value: f.billed,
              tone: 'bg-emerald-600',
            }))}
          />
        </DashCard>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <DashCard title="Attendance trend" description="Monthly attendance rate (%)" className="lg:col-span-2">
          <LineTrendChart
            data={attendance.data.monthly.map((m) => ({ label: m.label, pct: m.presentPct }))}
            keys={[{ dataKey: 'pct', name: 'Attendance %' }]}
            colors={['#10b981']}
            domain={[0, 100]}
            height={250}
          />
        </DashCard>
        <DashCard title="Students by gender" description="Male / female split.">
          <DonutChart
            data={students.data.byGender.map((g) => ({ name: g.gender, value: g.count }))}
          />
        </DashCard>
      </div>
    </div>
  );
}