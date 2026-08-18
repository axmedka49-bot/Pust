'use client';

import { useQuery } from '@tanstack/react-query';
import { CalendarCheck, CalendarX, Clock, UserCheck } from 'lucide-react';
import { attendanceReport } from '@/lib/reports-api';
import { CardShell, ExportButtons, num, ReportError, ReportLoading, Stat, TitleCase } from './shared';
import { DonutChart, TrendChart } from './charts';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

export function AttendanceTab() {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['report-attendance'],
    queryFn: attendanceReport,
  });

  if (isLoading) return <ReportLoading />;
  if (isError || !data) return <ReportError message={(error as Error)?.message} />;

  const statusRows = data.byStatus.map((r) => ({ name: TitleCase(r.status), value: r.count }));

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <ExportButtons kind="attendance" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={<CalendarCheck className="h-4 w-4" />} label="Total records" value={num(data.total)} />
        <Stat icon={<UserCheck className="h-4 w-4" />} label="Present rate" value={`${data.presentPct}%`} tone="text-emerald-600" />
        <Stat icon={<Clock className="h-4 w-4" />} label="Late" value={num(data.late)} />
        <Stat icon={<CalendarX className="h-4 w-4" />} label="Absent" value={num(data.absent)} tone="text-destructive" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <CardShell title="By status" description="Present, late, absent and excused." icon={<CalendarCheck className="h-5 w-5" />}>
          <DonutChart data={statusRows} />
        </CardShell>

        <CardShell title="Attendance trend" description="Present rate by month." icon={<CalendarCheck className="h-5 w-5" />}>
          <TrendChart data={data.monthly} keys={[{ dataKey: 'presentPct', name: 'Present %' }]} colors={['#2563eb']} />
        </CardShell>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <CardShell title="By course" description="Attendance split per course." icon={<CalendarCheck className="h-5 w-5" />}>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Course</TableHead>
                  <TableHead>Present</TableHead>
                  <TableHead>Late</TableHead>
                  <TableHead>Absent</TableHead>
                  <TableHead>Excused</TableHead>
                  <TableHead>Rate</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.byCourse.map((c) => (
                  <TableRow key={c.course}>
                    <TableCell className="font-medium">{c.course}</TableCell>
                    <TableCell>{num(c.PRESENT)}</TableCell>
                    <TableCell>{num(c.LATE)}</TableCell>
                    <TableCell>{num(c.ABSENT)}</TableCell>
                    <TableCell>{num(c.EXCUSED)}</TableCell>
                    <TableCell>{c.presentPct}%</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardShell>

        <CardShell title="By programme" description="Attendance rate per programme." icon={<CalendarCheck className="h-5 w-5" />}>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Programme</TableHead>
                  <TableHead>Records</TableHead>
                  <TableHead>Present rate</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.byProgram.map((p) => (
                  <TableRow key={p.program}>
                    <TableCell className="font-medium">{TitleCase(p.program)}</TableCell>
                    <TableCell>{num(p.total)}</TableCell>
                    <TableCell>{p.presentPct}%</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardShell>
      </div>
    </div>
  );
}
