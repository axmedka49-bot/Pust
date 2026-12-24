'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, Users, FileText, TrendingUp, CalendarDays } from 'lucide-react';
import { getLecturerMyCourses } from '@/lib/lecturer-api';
import { PageHeading } from '@/components/page-heading';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';

export default function LecturerCoursesPage() {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['lecturer-my-courses'],
    queryFn: getLecturerMyCourses,
  });

  const stats = [
    { label: 'Courses', value: data?.courseCount ?? 0, icon: BookOpen },
    { label: 'Students', value: data?.studentCount ?? 0, icon: Users },
    { label: 'Assignments', value: data?.assignmentCount ?? 0, icon: FileText },
    { label: 'Pending Grading', value: data?.pendingGradingCount ?? 0, icon: TrendingUp },
  ];

  return (
    <div className="space-y-6">
      <PageHeading
        title="My Courses"
        description="All courses assigned to you this semester, with student counts and quick links."
        backHref="/lecturer"
        backLabel="Dashboard"
      />

      {isError && (
        <p className="text-sm text-destructive">Failed to load courses. {(error as Error).message}</p>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label}>
            <CardContent className="flex items-center gap-4 p-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                <s.icon className="h-5 w-5 text-primary" />
              </div>
              <div>
                <div className="text-2xl font-semibold">{isLoading ? <Skeleton className="h-6 w-12" /> : s.value}</div>
                <p className="text-xs text-muted-foreground">{s.label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <BookOpen className="h-5 w-5" /> Assigned Courses
          </CardTitle>
          <CardDescription>
            {isLoading ? 'Loading…' : `${data?.courses.length ?? 0} course(s) assigned to you`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-16" />)}
            </div>
          ) : (data?.courses.length ?? 0) === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No courses assigned to you yet. Contact the registrar or academic office.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {data?.courses.map((c) => (
                <Card key={c.id} className="overflow-hidden border transition hover:border-primary/50">
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="text-xs font-medium text-muted-foreground">{c.code}</p>
                        <h3 className="mt-0.5 font-semibold leading-tight">{c.title}</h3>
                      </div>
                      {c.credits ? <Badge variant="outline">{c.credits} cr</Badge> : null}
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1 text-xs text-muted-foreground">
                      {c.faculty ? <span>{c.faculty}</span> : null}
                      {c.department ? <span>· {c.department}</span> : null}
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
                      <div className="flex items-center gap-1.5">
                        <Users className="h-4 w-4 text-muted-foreground" />
                        <span>{c.students}</span>
                        <span className="text-xs text-muted-foreground">students</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <FileText className="h-4 w-4 text-muted-foreground" />
                        <span>{c.assignments}</span>
                        <span className="text-xs text-muted-foreground">assignments</span>
                      </div>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Link href={`/lecturer/attendance?course=${c.id}`}>
                        <Badge variant="secondary" className="cursor-pointer">Attendance</Badge>
                      </Link>
                      <Link href={`/lecturer/assignments?course=${c.id}`}>
                        <Badge variant="secondary" className="cursor-pointer">Assignments</Badge>
                      </Link>
                      <Link href={`/lecturer/grade-entry?course=${c.id}`}>
                        <Badge variant="secondary" className="cursor-pointer">Grades</Badge>
                      </Link>
                      <Link href={`/lecturer/progress?course=${c.id}`}>
                        <Badge variant="secondary" className="cursor-pointer">Progress</Badge>
                      </Link>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
