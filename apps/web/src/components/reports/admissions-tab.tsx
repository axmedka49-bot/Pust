'use client';

import { useQuery } from '@tanstack/react-query';
import { BarChart3, ClipboardList, CheckCircle2, TrendingUp, UserPlus } from 'lucide-react';
import { admissionsReport } from '@/lib/reports-api';
import { Bar, CardShell, ExportButtons, num, ReportError, ReportLoading, Stat, TitleCase } from './shared';
import { DonutChart } from './charts';

export function AdmissionsTab() {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['report-admissions'],
    queryFn: admissionsReport,
  });

  if (isLoading) return <ReportLoading />;
  if (isError || !data) return <ReportError message={(error as Error)?.message} />;

  const maxProgram = Math.max(...data.byProgram.map((r) => r.count), 1);
  const statusRows = data.byStatus.map((r) => ({ name: TitleCase(r.status), value: r.count }));
  const sourceRows = data.bySource.map((r) => ({ name: TitleCase(r.source), value: r.count }));

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <ExportButtons kind="admissions" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={<ClipboardList className="h-4 w-4" />} label="Total applications" value={num(data.total)} />
        <Stat icon={<UserPlus className="h-4 w-4" />} label="Approved" value={num(data.approved)} sub={`${data.approvalRate}% approval rate`} tone="text-emerald-600" />
        <Stat icon={<CheckCircle2 className="h-4 w-4" />} label="Enrolled" value={num(data.enrolled)} sub={`${data.conversionRate}% conversion`} tone="text-primary" />
        <Stat icon={<TrendingUp className="h-4 w-4" />} label="Decision rate" value={`${data.decisionRate}%`} sub={`${num(data.pending)} still pending`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <CardShell title="Applications by status" description="Current pipeline state." icon={<ClipboardList className="h-5 w-5" />}>
          <DonutChart data={statusRows} />
        </CardShell>

        <CardShell title="Applications by source" description="How applicants found us." icon={<BarChart3 className="h-5 w-5" />}>
          <DonutChart data={sourceRows} />
        </CardShell>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <CardShell title="By program" description="Applications per programme." icon={<BarChart3 className="h-5 w-5" />}>
          <div className="space-y-3">
            {data.byProgram.map((r) => (
              <div key={r.program}>
                <div className="mb-1 flex items-center justify-between text-sm">
                  <span className="font-medium">{TitleCase(r.program)}</span>
                  <span className="text-muted-foreground">{num(r.count)}</span>
                </div>
                <Bar value={r.count} max={maxProgram} tone="bg-primary" />
              </div>
            ))}
          </div>
        </CardShell>

        <CardShell title="By campus" description="Applications per campus." icon={<BarChart3 className="h-5 w-5" />}>
          <div className="space-y-3">
            {data.byCampus.map((r) => (
              <div key={r.campus}>
                <div className="mb-1 flex items-center justify-between text-sm">
                  <span className="font-medium">{TitleCase(r.campus)}</span>
                  <span className="text-muted-foreground">{num(r.count)}</span>
                </div>
                <Bar value={r.count} max={Math.max(...data.byCampus.map((c) => c.count), 1)} tone="bg-secondary-foreground" />
              </div>
            ))}
          </div>
        </CardShell>
      </div>
    </div>
  );
}
