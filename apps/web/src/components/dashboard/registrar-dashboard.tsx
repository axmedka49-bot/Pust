'use client';

import { useQuery } from '@tanstack/react-query';
import { BookOpen, CalendarCheck, GraduationCap, UserCheck } from 'lucide-react';
import { admissionsReport, attendanceReport, studentsReport, academicsReport } from '@/lib/reports-api';
import { DonutChart, LineTrendChart, TrendChart } from '@/components/reports/charts';
import { BarList, DashCard, DashLoading, Stat } from './shared';

const num = (n: number) => n.toLocaleString();

export function RegistrarDashboard() {
  const admissions = useQuery({ queryKey: ['dash-admissions'], queryFn: admissionsReport });
  const students = useQuery({ queryKey: ['dash-students'], queryFn: studentsReport });
  const academics = useQuery({ queryKey: ['dash-academics'], queryFn: academicsReport });
  const attendance = useQuery({ queryKey: ['dash-attendance'], queryFn: attendanceReport });

  if (admissions.isLoading || students.isLoading || academics.isLoading || attendance.isLoading) return <DashLoading />;
  const err = admissions.error ?? students.error ?? academics.error ?? attendance.error;
  if (err || !admissions.data || !students.data || !academics.data || !attendance.data) {
    return <p className="text-sm text-destructive">Failed to load dashboard. {(err as Error)?.message}</p>;
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={<GraduationCap className="h-4 w-4" />} label="Applications" value={num(admissions.data.total)} sub={`${num(admissions.data.pending)} pending`} />
        <Stat icon={<UserCheck className="h-4 w-4" />} label="Enrolled" value={num(admissions.data.enrolled)} sub={`${admissions.data.conversionRate}% conversion`} />
        <Stat icon={<BookOpen className="h-4 w-4" />} label="Enrolments" value={num(academics.data.total)} sub={`${academics.data.passRate}% pass rate`} />
        <Stat icon={<CalendarCheck className="h-4 w-4" />} label="Attendance rate" value={`${attendance.data.presentPct}%`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <DashCard title="Application pipeline" description="Distribution by status.">
          <DonutChart data={admissions.data.byStatus.map((s) => ({ name: s.status, value: s.count }))} />
        </DashCard>
        <DashCard title="Applications trend" description="Applications per month." className="lg:col-span-2">
          <TrendChart
            data={admissions.data.byMonth.map((m) => ({ label: m.month, count: m.count }))}
            keys={[{ dataKey: 'count', name: 'Applications' }]}
            colors={['#8b5cf6']}
            height={250}
          />
        </DashCard>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <DashCard title="Enrolment by programme" description="Current student distribution.">
          <BarList rows={students.data.byProgram.map((p) => ({ label: p.program, value: p.count }))} />
        </DashCard>
        <DashCard title="Grade distribution" description="Students per grade band.">
          <BarList
            rows={academics.data.gradeDistribution.map((g) => ({
              label: g.grade,
              value: g.count,
              tone: 'bg-secondary-foreground',
            }))}
          />
        </DashCard>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <DashCard title="Students by campus" description="Enrolment per campus.">
          <DonutChart data={students.data.byCampus.map((c) => ({ name: c.campus, value: c.count }))} />
        </DashCard>
        <DashCard title="Attendance trend" description="Monthly attendance rate (%)" className="lg:col-span-2">
          <LineTrendChart
            data={attendance.data.monthly.map((m) => ({ label: m.label, pct: m.presentPct }))}
            keys={[{ dataKey: 'pct', name: 'Attendance %' }]}
            colors={['#06b6d4']}
            domain={[0, 100]}
            height={250}
          />
        </DashCard>
      </div>
    </div>
  );
}