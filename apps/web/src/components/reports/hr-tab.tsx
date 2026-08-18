'use client';

import { useQuery } from '@tanstack/react-query';
import { Briefcase, FileCheck2, Gauge, Users } from 'lucide-react';
import { hrReport } from '@/lib/reports-api';
import { Bar, CardShell, ExportButtons, num, ReportError, ReportLoading, Stat, TitleCase } from './shared';
import { DonutChart } from './charts';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

export function HrTab() {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['report-hr'],
    queryFn: hrReport,
  });

  if (isLoading) return <ReportLoading />;
  if (isError || !data) return <ReportError message={(error as Error)?.message} />;

  const maxDept = Math.max(...data.byDepartment.map((r) => r.count), 1);
  const maxType = Math.max(...data.byEmploymentType.map((r) => r.count), 1);
  const maxRating = Math.max(...data.performanceByRating.map((r) => r.count), 1);
  const contractRows = data.contracts.map((r) => ({ name: TitleCase(r.status), value: r.contracts }));

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <ExportButtons kind="hr" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={<Users className="h-4 w-4" />} label="Total employees" value={num(data.totalEmployees)} />
        <Stat icon={<Briefcase className="h-4 w-4" />} label="Active" value={num(data.activeEmployees)} tone="text-emerald-600" />
        <Stat icon={<Gauge className="h-4 w-4" />} label="Avg performance" value={`${data.avgPerformanceScore.toFixed(1)}`} sub="/ 100" />
        <Stat icon={<FileCheck2 className="h-4 w-4" />} label="Leave days used" value={num(data.leaveDaysUsed)} sub={`${num(data.leaveApprovedDays)} approved`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <CardShell title="By department" description="Headcount per department." icon={<Briefcase className="h-5 w-5" />}>
          <div className="space-y-3">
            {data.byDepartment.map((r) => (
              <div key={r.department}>
                <div className="mb-1 flex items-center justify-between text-sm">
                  <span className="font-medium">{TitleCase(r.department)}</span>
                  <span className="text-muted-foreground">{num(r.count)}</span>
                </div>
                <Bar value={r.count} max={maxDept} tone="bg-primary" />
              </div>
            ))}
          </div>
        </CardShell>

        <CardShell title="Employment type" description="Contract mix." icon={<Briefcase className="h-5 w-5" />}>
          <div className="space-y-3">
            {data.byEmploymentType.map((r) => (
              <div key={r.type}>
                <div className="mb-1 flex items-center justify-between text-sm">
                  <span className="font-medium">{TitleCase(r.type)}</span>
                  <span className="text-muted-foreground">{num(r.count)}</span>
                </div>
                <Bar value={r.count} max={maxType} tone="bg-secondary-foreground" />
              </div>
            ))}
          </div>
        </CardShell>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <CardShell title="Contract status" description="Active and expired contracts." icon={<FileCheck2 className="h-5 w-5" />}>
          <DonutChart data={contractRows} height={220} />
        </CardShell>

        <CardShell title="Performance ratings" description="Reviews by rating band." icon={<Gauge className="h-5 w-5" />}>
          <div className="space-y-3">
            {data.performanceByRating.map((r) => (
              <div key={r.rating}>
                <div className="mb-1 flex items-center justify-between text-sm">
                  <span className="font-medium">{TitleCase(r.rating)}</span>
                  <span className="text-muted-foreground">{num(r.count)}</span>
                </div>
                <Bar value={r.count} max={maxRating} tone="bg-primary" />
              </div>
            ))}
          </div>
        </CardShell>

        <CardShell title="Recruitment funnel" description="Applications by stage." icon={<Briefcase className="h-5 w-5" />}>
          <dl className="space-y-2 text-sm">
            <Row k="Job postings" v={num(data.recruitment.jobPostings)} />
            <Row k="Applications" v={num(data.recruitment.applications)} />
            <Row k="Hired" v={num(data.recruitment.hired)} tone="text-emerald-600" />
          </dl>
        </CardShell>
      </div>

      <CardShell title="Leave by type" description="Approved leave days per category." icon={<FileCheck2 className="h-5 w-5" />}>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Type</TableHead>
                <TableHead>Requests</TableHead>
                <TableHead>Days</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.leaveByType.map((r) => (
                <TableRow key={r.type}>
                  <TableCell className="font-medium">{TitleCase(r.type)}</TableCell>
                  <TableCell>{num(r.count)}</TableCell>
                  <TableCell>{num(r.days)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardShell>
    </div>
  );
}

function Row({ k, v, tone }: { k: string; v: string | number; tone?: string }) {
  return (
    <div className="flex items-center justify-between border-b border-border/50 pb-1 last:border-0">
      <dt className="text-muted-foreground">{k}</dt>
      <dd className={`font-medium ${tone ?? ''}`}>{v}</dd>
    </div>
  );
}
