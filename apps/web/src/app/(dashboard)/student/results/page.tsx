'use client';

import { useQuery } from '@tanstack/react-query';
import { ClipboardList, GraduationCap } from 'lucide-react';
import { getMyExamMarks, getMyResults } from '@/lib/student-portal-api';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { PageHeading } from '@/components/page-heading';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

function gradeVariant(g?: string | null): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (!g) return 'secondary';
  if (g.startsWith('A')) return 'default';
  if (g.startsWith('B')) return 'secondary';
  return 'destructive';
}

export default function StudentResultsPage() {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['my-results'],
    queryFn: getMyResults,
  });
  const examMarks = useQuery({
    queryKey: ['my-exam-marks'],
    queryFn: getMyExamMarks,
  });

  return (
    <div className="space-y-6">
      <PageHeading
        title="Results"
        description="Your semester results per course."
        backHref="/student"
        backLabel="Dashboard"
      />

      {(data?.withheld || examMarks.data?.withheld) ? (
        <div className="rounded-md border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          {data?.message ?? examMarks.data?.message}
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <GraduationCap className="h-5 w-5" /> Semester results
          </CardTitle>
          <CardDescription>{data?.results.length ?? 0} courses graded</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              {[...Array(4)].map((_, i) => (
                <Skeleton key={i} className="h-10" />
              ))}
            </div>
          ) : isError ? (
            <p className="text-sm text-destructive">Failed to load results. {(error as Error).message}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Course</TableHead>
                  <TableHead>Credits</TableHead>
                  <TableHead>Score</TableHead>
                  <TableHead>Grade</TableHead>
                  <TableHead>POINTS</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data?.results.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-mono text-xs text-primary">{r.course.code}</TableCell>
                    <TableCell className="font-medium">{r.course.title}</TableCell>
                    <TableCell>{r.credits}</TableCell>
                    <TableCell>{r.score}</TableCell>
                    <TableCell>
                      <Badge variant={gradeVariant(r.grade)}>{r.grade}</Badge>
                    </TableCell>
                    <TableCell>{r.points.toFixed(1)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ClipboardList className="h-5 w-5" /> Released exam marks
          </CardTitle>
          <CardDescription>Marks from released exams (midterms, CATs, attendance release automatically; final exams release once the administration completes the review).</CardDescription>
        </CardHeader>
        <CardContent>
          {examMarks.isLoading ? (
            <div className="space-y-2">
              {[...Array(2)].map((_, i) => (
                <Skeleton key={i} className="h-10" />
              ))}
            </div>
          ) : !examMarks.data?.courses?.length ? (
            <p className="py-6 text-center text-sm text-muted-foreground">No released exam marks yet.</p>
          ) : (
            <div className="space-y-4">
              {examMarks.data.courses.map((c) => (
                <div key={c.course.id}>
                  <p className="mb-2 text-sm font-semibold">{c.course.code} — {c.course.title}</p>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Exam</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead className="text-right">Score</TableHead>
                        <TableHead className="text-right">Max</TableHead>
                        <TableHead>Date</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {c.exams.map((e) => (
                        <TableRow key={e.examId}>
                          <TableCell className="font-medium">{e.title}</TableCell>
                          <TableCell>{e.type === 'MIDTERM' ? 'Midterm (20%)' : e.type === 'CAT' ? 'CAT' : e.type === 'ATTENDANCE' ? 'Attendance' : e.type}</TableCell>
                          <TableCell className="text-right tabular-nums">{e.score}</TableCell>
                          <TableCell className="text-right text-muted-foreground">{e.maxMarks}</TableCell>
                          <TableCell className="text-muted-foreground">{e.date ? new Date(e.date).toLocaleDateString() : '—'}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {Boolean(examMarks.data?.assessmentItems?.length) && (
        <Card>
          <CardHeader>
            <CardTitle>Assessment points</CardTitle>
            <CardDescription>Quizzes, assignments and other work, as your lecturers enter them.</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Course</TableHead>
                  <TableHead>Semester</TableHead>
                  <TableHead>Item</TableHead>
                  <TableHead className="text-right">Points</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {examMarks.data!.assessmentItems.map((i) => (
                  <TableRow key={i.id}>
                    <TableCell className="font-medium">{i.course}</TableCell>
                    <TableCell className="text-muted-foreground">{i.semester}</TableCell>
                    <TableCell>{i.name}</TableCell>
                    <TableCell className="text-right tabular-nums">{i.score} / {i.maxMarks}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}