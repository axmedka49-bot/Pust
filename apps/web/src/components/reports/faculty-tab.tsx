'use client';

import { useQuery } from '@tanstack/react-query';
import { Award, BookOpen, CalendarCheck, Users } from 'lucide-react';
import { facultyReport } from '@/lib/reports-api';
import { CardShell, ExportButtons, num, ReportError, ReportLoading, Stat, TitleCase } from './shared';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

function valueOrDash(v: number | null | undefined) {
  return v == null ? '—' : `${v.toFixed(1)}%`;
}

export function FacultyTab() {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['report-faculty'],
    queryFn: facultyReport,
  });

  if (isLoading) return <ReportLoading />;
  if (isError || !data) return <ReportError message={(error as Error)?.message} />;

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <ExportButtons kind="faculty" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={<Users className="h-4 w-4" />} label="Lecturers" value={num(data.totalLecturers)} />
        <Stat icon={<BookOpen className="h-4 w-4" />} label="Active courses" value={num(data.activeCourses)} />
        <Stat icon={<CalendarCheck className="h-4 w-4" />} label="Enrolments" value={num(data.totalEnrollments)} />
        <Stat icon={<Award className="h-4 w-4" />} label="Avg attendance" value={`${data.avgAttendancePct}%`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <CardShell title="By department" description="Lecturers, courses and performance per department." icon={<Users className="h-5 w-5" />}>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Department</TableHead>
                  <TableHead>Lecturers</TableHead>
                  <TableHead>Courses</TableHead>
                  <TableHead>Avg score</TableHead>
                  <TableHead>Attendance</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.byDepartment.map((d) => (
                  <TableRow key={d.department}>
                    <TableCell className="font-medium">{TitleCase(d.department)}</TableCell>
                    <TableCell>{num(d.lecturers)}</TableCell>
                    <TableCell>{num(d.courses)}</TableCell>
                    <TableCell>{d.avgScore == null ? '—' : `${d.avgScore.toFixed(1)}%`}</TableCell>
                    <TableCell>{valueOrDash(d.attendancePct)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardShell>

        <CardShell title="Top performers" description="Highest average scores." icon={<Award className="h-5 w-5" />}>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Lecturer</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead>Avg score</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.topByScore.map((l) => (
                  <TableRow key={l.name}>
                    <TableCell className="font-medium">{l.name}</TableCell>
                    <TableCell>{TitleCase(l.department)}</TableCell>
                    <TableCell>{l.avgScore == null ? '—' : `${l.avgScore.toFixed(1)}%`}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardShell>
      </div>

      <CardShell title="By workload" description="Courses and students assigned per lecturer." icon={<BookOpen className="h-5 w-5" />}>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Lecturer</TableHead>
                <TableHead>Department</TableHead>
                <TableHead>Courses</TableHead>
                <TableHead>Students</TableHead>
                <TableHead>Attendance</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.byWorkload.map((l) => (
                <TableRow key={l.name}>
                  <TableCell className="font-medium">{l.name}</TableCell>
                  <TableCell>{TitleCase(l.department)}</TableCell>
                  <TableCell>{num(l.courseCount)}</TableCell>
                  <TableCell>{num(l.studentCount)}</TableCell>
                  <TableCell>{valueOrDash(l.avgAttendancePct)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardShell>
    </div>
  );
}
