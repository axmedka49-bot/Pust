'use client';

import { useQuery } from '@tanstack/react-query';
import { Award, BookOpen, CalendarCheck, GraduationCap } from 'lucide-react';
import { academicsReport, attendanceReport, facultyReport, studentsReport } from '@/lib/reports-api';
import { DonutChart, LineTrendChart } from '@/components/reports/charts';
import { BarList, DashCard, DashLoading, Stat } from './shared';

const num = (n: number) => n.toLocaleString();

export function DeanDashboard() {
  const students = useQuery({ queryKey: ['dash-students'], queryFn: studentsReport });
  const academics = useQuery({ queryKey: ['dash-academics'], queryFn: academicsReport });
  const attendance = useQuery({ queryKey: ['dash-attendance'], queryFn: attendanceReport });
  const faculty = useQuery({ queryKey: ['dash-faculty'], queryFn: facultyReport });

  if (students.isLoading || academics.isLoading || attendance.isLoading || faculty.isLoading) return <DashLoading />;
  const err = students.error ?? academics.error ?? attendance.error ?? faculty.error;
  if (err || !students.data || !academics.data || !attendance.data || !faculty.data) {
    return <p className="text-sm text-destructive">Failed to load dashboard. {(err as Error)?.message}</p>;
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={<GraduationCap className="h-4 w-4" />} label="Students" value={num(students.data.total)} sub={`${students.data.active} active`} />
        <Stat icon={<Award className="h-4 w-4" />} label="Pass rate" value={`${academics.data.passRate}%`} tone="text-emerald-600" />
        <Stat icon={<CalendarCheck className="h-4 w-4" />} label="Attendance rate" value={`${attendance.data.presentPct}%`} />
        <Stat icon={<BookOpen className="h-4 w-4" />} label="Faculty" value={num(faculty.data.totalLecturers)} sub={`${faculty.data.activeCourses} courses`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <DashCard title="Students by programme" description="Enrolment per programme.">
          <BarList rows={students.data.byProgram.map((p) => ({ label: p.program, value: p.count }))} />
        </DashCard>
        <DashCard title="Grade distribution" description="Academic performance by grade band.">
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

      <div className="grid gap-6 lg:grid-cols-2">
        <DashCard title="Lecturers by department" description="Teaching staff per department.">
          <BarList
            rows={faculty.data.byDepartment.map((d) => ({
              label: d.department,
              value: d.lecturers,
            }))}
          />
        </DashCard>
        <DashCard title="Course workload" description="Active courses per lecturer.">
          <BarList
            rows={faculty.data.byWorkload.map((l) => ({
              label: l.name,
              value: l.courseCount,
              tone: 'bg-emerald-600',
            }))}
          />
        </DashCard>
      </div>
    </div>
  );
}