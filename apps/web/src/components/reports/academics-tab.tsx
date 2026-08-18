'use client';

import { useQuery } from '@tanstack/react-query';
import { BookOpen, CheckCircle2, Percent, Trophy } from 'lucide-react';
import { academicsReport } from '@/lib/reports-api';
import { CardShell, ExportButtons, num, ReportError, ReportLoading, Stat, TitleCase } from './shared';
import { TrendChart } from './charts';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

export function AcademicsTab() {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['report-academics'],
    queryFn: academicsReport,
  });

  if (isLoading) return <ReportLoading />;
  if (isError || !data) return <ReportError message={(error as Error)?.message} />;

  const maxGrade = Math.max(...data.gradeDistribution.map((r) => r.count), 1);
  const gradeRows = data.gradeDistribution.map((r) => ({ label: r.grade, count: r.count }));

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <ExportButtons kind="academics" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={<BookOpen className="h-4 w-4" />} label="Enrolments" value={num(data.total)} />
        <Stat icon={<CheckCircle2 className="h-4 w-4" />} label="Pass rate" value={`${data.passRate}%`} tone="text-emerald-600" />
        <Stat icon={<Percent className="h-4 w-4" />} label="Average score" value={`${data.avgScore}%`} />
        <Stat icon={<Trophy className="h-4 w-4" />} label="Average points" value={`${data.avgPoints.toFixed(2)}`} />
      </div>

      <CardShell title="Grade distribution" description="Students per grade band." icon={<Trophy className="h-5 w-5" />}>
        <TrendChart data={gradeRows} keys={[{ dataKey: 'count', name: 'Students' }]} colors={['#2563eb']} />
      </CardShell>

      <div className="grid gap-6 lg:grid-cols-2">
        <CardShell title="By course" description="Enrolments and performance per course." icon={<BookOpen className="h-5 w-5" />}>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Course</TableHead>
                  <TableHead>Enrolments</TableHead>
                  <TableHead>Avg score</TableHead>
                  <TableHead>Pass rate</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.byCourse.map((c) => (
                  <TableRow key={c.course}>
                    <TableCell className="font-medium">{c.course}</TableCell>
                    <TableCell>{num(c.count)}</TableCell>
                    <TableCell>{c.avgScore}%</TableCell>
                    <TableCell>{c.passRate}%</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardShell>

        <CardShell title="By programme" description="Average points per programme." icon={<Trophy className="h-5 w-5" />}>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Programme</TableHead>
                  <TableHead>Enrolments</TableHead>
                  <TableHead>Avg points</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.byProgram.map((p) => (
                  <TableRow key={p.program}>
                    <TableCell className="font-medium">{TitleCase(p.program)}</TableCell>
                    <TableCell>{num(p.count)}</TableCell>
                    <TableCell>{p.avgPoints.toFixed(2)}</TableCell>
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
