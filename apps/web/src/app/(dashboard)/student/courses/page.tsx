'use client';

import { useQuery } from '@tanstack/react-query';
import { BookOpen } from 'lucide-react';
import { getMyCourses } from '@/lib/student-portal-api';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { CurrentSemesterBadge } from '@/components/current-semester-badge';
import { PageHeading } from '@/components/page-heading';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

export default function StudentCoursesPage() {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['my-courses'],
    queryFn: getMyCourses,
  });

  return (
    <div className="space-y-6">
      <PageHeading
        title="My Courses"
        description="Courses enrolled for the current semester."
        backHref="/student"
        backLabel="Dashboard"
        actions={<CurrentSemesterBadge />}
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BookOpen className="h-5 w-5" /> Enrolled ({data?.courses.length ?? 0})
          </CardTitle>
          <CardDescription>Your current enrolment across the semester.</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              {[...Array(4)].map((_, i) => (
                <Skeleton key={i} className="h-12" />
              ))}
            </div>
          ) : isError ? (
            <p className="text-sm text-destructive">Failed to load courses. {(error as Error).message}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Title</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead>Lecturer</TableHead>
                  <TableHead>Credits</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data?.courses.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-mono text-xs text-primary">{c.code}</TableCell>
                    <TableCell className="font-medium">{c.title}</TableCell>
                    <TableCell>{c.department ?? '—'}</TableCell>
                    <TableCell>{c.lecturer ?? '—'}</TableCell>
                    <TableCell>
                      <Badge variant="secondary">{c.credits} CR</Badge>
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