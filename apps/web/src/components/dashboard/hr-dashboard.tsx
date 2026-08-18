'use client';

import { useQuery } from '@tanstack/react-query';
import { Briefcase, FileCheck2, Gauge, Users } from 'lucide-react';
import { hrReport } from '@/lib/reports-api';
import { DonutChart } from '@/components/reports/charts';
import { BarList, DashCard, DashLoading, Stat } from './shared';

const num = (n: number) => n.toLocaleString();

export function HrDashboard() {
  const hr = useQuery({ queryKey: ['dash-hr'], queryFn: hrReport });

  if (hr.isLoading) return <DashLoading />;
  if (hr.isError || !hr.data) {
    return <p className="text-sm text-destructive">Failed to load dashboard. {(hr.error as Error)?.message}</p>;
  }

  const d = hr.data;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={<Users className="h-4 w-4" />} label="Total employees" value={num(d.totalEmployees)} />
        <Stat icon={<Briefcase className="h-4 w-4" />} label="Active employees" value={num(d.activeEmployees)} tone="text-emerald-600" />
        <Stat icon={<Gauge className="h-4 w-4" />} label="Avg performance" value={`${d.avgPerformanceScore.toFixed(1)} / 100`} />
        <Stat icon={<FileCheck2 className="h-4 w-4" />} label="Leave days used" value={num(d.leaveDaysUsed)} sub={`${num(d.leaveApprovedDays)} approved`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <DashCard title="Headcount by department" description="Employees per department." className="lg:col-span-2">
          <BarList rows={d.byDepartment.map((dept) => ({ label: dept.department, value: dept.count }))} />
        </DashCard>
        <DashCard title="Employment type" description="Distribution by contract type.">
          <DonutChart data={d.byEmploymentType.map((t) => ({ name: t.type, value: t.count }))} />
        </DashCard>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <DashCard title="Leave by type" description="Approved leave days per category.">
          <BarList
            rows={d.leaveByType.map((l) => ({
              label: l.type,
              value: l.days,
              tone: 'bg-secondary-foreground',
            }))}
          />
        </DashCard>
        <DashCard title="Performance by rating" description="Employee count per rating band.">
          <BarList
            rows={d.performanceByRating.map((r) => ({
              label: r.rating,
              value: r.count,
              tone: 'bg-emerald-600',
            }))}
          />
        </DashCard>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <DashCard title="Recruitment funnel" description="Candidates at each stage.">
          <BarList
            rows={d.recruitment.funnel.map((f) => ({
              label: f.status,
              value: f.applications,
            }))}
          />
        </DashCard>
        <DashCard title="Contracts" description="Active vs expired contracts.">
          <DonutChart data={d.contracts.map((c) => ({ name: c.status, value: c.contracts }))} />
        </DashCard>
        <DashCard title="Leave status" description="Requests by current state.">
          <BarList rows={d.leaveByStatus.map((l) => ({ label: l.status, value: l.count }))} />
        </DashCard>
      </div>
    </div>
  );
}