'use client';

import { useQuery } from '@tanstack/react-query';
import { BarChart3, GraduationCap, UserCheck, UserX } from 'lucide-react';
import { studentsReport } from '@/lib/reports-api';
import { Bar, CardShell, ExportButtons, num, ReportError, ReportLoading, Stat, TitleCase } from './shared';
import { DonutChart } from './charts';

export function StudentsTab() {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['report-students'],
    queryFn: studentsReport,
  });

  if (isLoading) return <ReportLoading />;
  if (isError || !data) return <ReportError message={(error as Error)?.message} />;

  const statusRows = data.byStatus.map((r) => ({ name: TitleCase(r.status), value: r.count }));
  const maxProgram = Math.max(...data.byProgram.map((r) => r.count), 1);
  const maxYear = Math.max(...data.byYearOfStudy.map((r) => r.count), 1);
  const maxIntake = Math.max(...data.byIntake.map((r) => r.count), 1);

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <ExportButtons kind="students" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={<GraduationCap className="h-4 w-4" />} label="Total students" value={num(data.total)} />
        <Stat icon={<UserCheck className="h-4 w-4" />} label="Active students" value={num(data.active)} tone="text-emerald-600" />
        <Stat icon={<UserX className="h-4 w-4" />} label="Inactive" value={`${data.inactivePct}%`} tone="text-destructive" />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <CardShell title="By status" description="Enrolment status mix." icon={<BarChart3 className="h-5 w-5" />}>
          <DonutChart data={statusRows} height={220} />
        </CardShell>

        <CardShell title="By gender" description="Gender distribution." icon={<BarChart3 className="h-5 w-5" />}>
          <DonutChart data={data.byGender.map((r) => ({ name: TitleCase(r.gender), value: r.count }))} height={220} />
        </CardShell>

        <CardShell title="By year of study" description="Cohort size per year." icon={<BarChart3 className="h-5 w-5" />}>
          <div className="space-y-3">
            {data.byYearOfStudy.map((r) => (
              <div key={r.year}>
                <div className="mb-1 flex items-center justify-between text-sm">
                  <span className="font-medium">{r.year}</span>
                  <span className="text-muted-foreground">{num(r.count)}</span>
                </div>
                <Bar value={r.count} max={maxYear} tone="bg-primary" />
              </div>
            ))}
          </div>
        </CardShell>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <CardShell title="By program" description="Students per programme." icon={<BarChart3 className="h-5 w-5" />}>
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

        <CardShell title="By intake year" description="Students per intake cohort." icon={<BarChart3 className="h-5 w-5" />}>
          <div className="space-y-3">
            {data.byIntake.map((r) => (
              <div key={r.year}>
                <div className="mb-1 flex items-center justify-between text-sm">
                  <span className="font-medium">{r.year}</span>
                  <span className="text-muted-foreground">{num(r.count)}</span>
                </div>
                <Bar value={r.count} max={maxIntake} tone="bg-secondary-foreground" />
              </div>
            ))}
          </div>
        </CardShell>
      </div>
    </div>
  );
}
