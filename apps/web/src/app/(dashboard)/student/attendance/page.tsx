'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ClipboardCheck, CheckCircle2, Clock3, XCircle } from 'lucide-react';
import { getMyAttendance } from '@/lib/student-portal-api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { CurrentSemesterBadge } from '@/components/current-semester-badge';
import { PageHeading } from '@/components/page-heading';

function statusVariant(s: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  switch (s) {
    case 'PRESENT':
      return 'default';
    case 'LATE':
      return 'secondary';
    case 'ABSENT':
      return 'destructive';
    default:
      return 'outline';
  }
}

function statusIcon(s: string) {
  if (s === 'PRESENT') return <CheckCircle2 className="h-3 w-3" />;
  if (s === 'LATE') return <Clock3 className="h-3 w-3" />;
  return <XCircle className="h-3 w-3" />;
}

export default function StudentAttendancePage() {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['my-attendance'],
    queryFn: getMyAttendance,
  });

  const [courseId, setCourseId] = useState<string>('');

  const summaries = (data?.summaries ?? []).filter((s) => !courseId || s.courseId === courseId);
  const records = (data?.records ?? []).filter((r) => !courseId || r.courseId === courseId);

  return (
    <div className="space-y-6">
      <PageHeading
        title="Attendance"
        description="Your attendance by course and recent sessions."
        backHref="/student"
        backLabel="Dashboard"
        actions={<CurrentSemesterBadge />}
      />

      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">Course</span>
          <select
            value={courseId}
            onChange={(e) => setCourseId(e.target.value)}
            className="h-9 min-w-60 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="">All courses</option>
            {(data?.summaries ?? []).map((s) => (
              <option key={s.courseId} value={s.courseId}>
                {s.code} — {s.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {isLoading ? (
          [...Array(4)].map((_, i) => <Skeleton key={i} className="h-24" />)
        ) : summaries.length === 0 ? (
          <p className="col-span-full py-8 text-center text-sm text-muted-foreground">
            No attendance recorded{courseId ? ' for this course' : ''}.
          </p>
        ) : (
          summaries.map((s) => (
            <Card key={s.courseId}>
              <CardContent className="p-5">
                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{s.code}</p>
                <p className="mt-1 truncate text-sm font-semibold">{s.title}</p>
                <p className="mt-3 text-2xl font-semibold">{s.attendanceRate}%</p>
                <p className="text-xs text-muted-foreground">
                  {s.present} present · {s.late} late · {s.absent} absent
                </p>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5" /> Recent sessions
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {isError ? (
            <p className="p-6 text-sm text-destructive">Failed to load attendance. {(error as Error).message}</p>
          ) : records.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">
              No sessions recorded{courseId ? ' for this course' : ''}.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Course</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {records.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>
                      <span className="font-medium">{r.course.title}</span>
                      <span className="ml-2 font-mono text-xs text-muted-foreground">{r.course.code}</span>
                    </TableCell>
                    <TableCell>{new Date(r.date).toLocaleDateString()}</TableCell>
                    <TableCell>
                      <Badge variant={statusVariant(r.status)} className="gap-1">
                        {statusIcon(r.status)} {r.status.charAt(0) + r.status.slice(1).toLowerCase()}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}