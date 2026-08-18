'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { TrendingUp, AlertTriangle } from 'lucide-react';
import { getLecturerOverview, getCourseProgress } from '@/lib/lecturer-api';
import { PageHeading } from '@/components/page-heading';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

export default function ProgressPage() {
  const overview = useQuery({ queryKey: ['lecturer-overview'], queryFn: getLecturerOverview });
  const [courseId, setCourseId] = useState<string>('');

  const { data, isLoading } = useQuery({
    queryKey: ['lecturer-progress', courseId],
    queryFn: () => getCourseProgress(courseId),
    enabled: !!courseId,
  });

  const courses = overview.data?.courses ?? [];
  const students = data?.students ?? [];

  return (
    <div className="space-y-6">
      <PageHeading
        title="Student Progress"
        description="Attendance rates and academic performance per student."
        backHref="/lecturer"
        backLabel="Dashboard"
      />

      <div className="space-y-1.5">
        <span className="text-xs font-medium text-muted-foreground">Course</span>
        <select
          value={courseId}
          onChange={(e) => setCourseId(e.target.value)}
          className="h-9 min-w-56 rounded-md border border-input bg-background px-3 text-sm"
        >
          <option value="">Select course…</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.code} — {c.title}
            </option>
          ))}
        </select>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <TrendingUp className="h-5 w-5" /> Progress
          </CardTitle>
          <CardDescription>
            {!courseId ? 'Pick a course to view progress.' : `${data?.course.title} · ${students.length} student(s)`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!courseId ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Select a course to load progress.</p>
          ) : isLoading ? (
            <div className="space-y-2">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-10" />
              ))}
            </div>
          ) : students.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No students enrolled in this course.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student</TableHead>
                  <TableHead>Attendance</TableHead>
                  <TableHead>Assignment avg</TableHead>
                  <TableHead>Result</TableHead>
                  <TableHead>Flag</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {students.map((s) => {
                  const rate = s.attendance.rate;
                  const atRisk = rate !== null && rate < 60;
                  return (
                    <TableRow key={s.studentProfileId}>
                      <TableCell>
                        <div className="font-medium">{s.name}</div>
                        <div className="text-xs text-muted-foreground">{s.studentId}</div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <div className="h-2 w-28 overflow-hidden rounded-full bg-muted">
                            <div
                              className={`h-full ${atRisk ? 'bg-destructive' : 'bg-primary'}`}
                              style={{ width: `${Math.min(rate ?? 0, 100)}%` }}
                            />
                          </div>
                          <span className="text-xs text-muted-foreground">{rate !== null ? `${rate}%` : '—'}</span>
                        </div>
                      </TableCell>
                      <TableCell>{s.assignmentAvg ?? '—'}</TableCell>
                      <TableCell>
                        {s.result ? (
                          <Badge variant={s.result.points >= 3.0 ? 'default' : 'secondary'}>
                            {s.result.grade ?? '—'}
                          </Badge>
                        ) : (
                          '—'
                        )}
                      </TableCell>
                      <TableCell>
                        {atRisk ? (
                          <Badge variant="destructive" className="gap-1">
                            <AlertTriangle className="h-3.5 w-3.5" /> At risk
                          </Badge>
                        ) : (
                          <span className="text-xs text-muted-foreground">OK</span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}