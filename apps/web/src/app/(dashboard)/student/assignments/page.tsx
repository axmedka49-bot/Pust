'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Clock, FileText, ListChecks, ArrowRight, BookOpen } from 'lucide-react';
import { getMyAssignments, getMyCourses, AssignmentItem } from '@/lib/student-portal-api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { CurrentSemesterBadge } from '@/components/current-semester-badge';
import { PageHeading } from '@/components/page-heading';
import { Skeleton } from '@/components/ui/skeleton';

function statusBadge(a: AssignmentItem) {
  const sub = a.submission;
  if (sub?.status === 'GRADED') {
    return (
      <Badge className="gap-1">
        <CheckCircle2 className="h-3 w-3" /> Graded {sub.grade}/{a.maxMarks}
      </Badge>
    );
  }
  if (sub?.status === 'SUBMITTED' || sub?.status === 'LATE') {
    return <Badge variant="secondary">Submitted</Badge>;
  }
  if (sub?.reopenedAt) {
    return <Badge variant="outline" className="gap-1">Re-open — resubmit</Badge>;
  }
  const overdue = new Date(a.dueAt).getTime() < Date.now();
  return <Badge variant={overdue ? 'destructive' : 'outline'}>{overdue ? 'Overdue' : 'Not submitted'}</Badge>;
}

export default function StudentAssignmentsPage() {
  const [courseId, setCourseId] = useState('');
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['my-assignments'],
    queryFn: getMyAssignments,
  });
  const coursesQuery = useQuery({
    queryKey: ['my-courses'],
    queryFn: getMyCourses,
  });

  const courses = coursesQuery.data?.courses ?? [];
  const assignments = (data?.assignments ?? []).filter((a) => !courseId || a.course.id === courseId);

  return (
    <div className="space-y-6">
      <PageHeading
        title="Assignments"
        description="Select a course to see your assignments and quizzes, then complete and track them."
        backHref="/student"
        backLabel="Dashboard"
        actions={<CurrentSemesterBadge />}
      />

      <Card>
        <CardContent className="flex flex-wrap items-center gap-2 pt-4">
          <BookOpen className="h-4 w-4 text-muted-foreground" />
          <label htmlFor="course-filter" className="text-sm font-medium text-muted-foreground">
            Course
          </label>
          <select
            id="course-filter"
            value={courseId}
            onChange={(e) => setCourseId(e.target.value)}
            className="h-9 min-w-52 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="">All courses</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} — {c.title}
              </option>
            ))}
          </select>
        </CardContent>
      </Card>

      <div className="space-y-4">
        {isLoading ? (
          [...Array(3)].map((_, i) => <Skeleton key={i} className="h-28" />)
        ) : isError ? (
          <p className="text-sm text-destructive">Failed to load assignments. {(error as Error).message}</p>
        ) : assignments.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            {courseId ? 'No assignments for this course yet.' : 'You have no assignments right now.'}
          </p>
        ) : (
          assignments.map((a) => {
            const submitted = a.submission?.status === 'SUBMITTED' || a.submission?.status === 'LATE' || a.submission?.status === 'GRADED';
            const reopened = !!a.submission?.reopenedAt && !a.submission?.submittedAt;
            return (
              <Card key={a.id}>
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <CardTitle className="flex items-center gap-2">
                        {a.type === 'MCQ' ? <ListChecks className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
                        {a.title}
                      </CardTitle>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {a.course.code} · {a.course.title}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {a.type === 'MCQ' ? (
                        <Badge variant="outline" className="gap-1"><ListChecks className="h-3 w-3" /> Quiz</Badge>
                      ) : (
                        <Badge variant="outline" className="gap-1"><FileText className="h-3 w-3" /> Direct</Badge>
                      )}
                      {statusBadge(a)}
                      <Badge variant="outline" className="gap-1">
                        <Clock className="h-3 w-3" /> Due {new Date(a.dueAt).toLocaleDateString()}
                      </Badge>
                    </div>
                  </div>
                </CardHeader>
                {a.description ? (
                  <CardContent className="border-t pb-2">
                    <p className="text-sm text-muted-foreground">{a.description}</p>
                  </CardContent>
                ) : null}
                <CardContent className="flex items-center justify-end border-t">
                  <Link href={`/student/assignments/${a.id}`}>
                    <Button size="sm" variant={submitted ? 'outline' : 'default'}>
                      {submitted ? 'View submission' : reopened ? 'Resubmit' : a.type === 'MCQ' ? 'Start quiz' : 'Start assignment'}
                      <ArrowRight className="ml-1.5 h-4 w-4" />
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}
