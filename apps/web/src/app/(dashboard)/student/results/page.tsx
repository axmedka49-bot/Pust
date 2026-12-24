'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ClipboardList, GraduationCap } from 'lucide-react';
import { getMyExamMarks, getMyResults } from '@/lib/student-portal-api';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { CurrentSemesterBadge } from '@/components/current-semester-badge';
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
  // The semester list comes from the unfiltered call, which also shows every semester.
  const all = useQuery({ queryKey: ['my-results', 'all'], queryFn: () => getMyResults() });
  const semesters = all.data?.semesters ?? [];
  // Until the student picks one, the running semester is selected; 'all' shows every semester.
  const [picked, setPicked] = useState<string | null>(null);
  const semesterId = picked ?? semesters.find((s) => s.isActive)?.id ?? 'all';
  const filter = semesterId === 'all' ? undefined : semesterId;
  const ready = !all.isLoading;
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['my-results', semesterId],
    queryFn: () => getMyResults(filter),
    enabled: ready,
  });
  const examMarks = useQuery({
    queryKey: ['my-exam-marks', semesterId],
    queryFn: () => getMyExamMarks(filter),
    enabled: ready,
  });

  return (
    <div className="space-y-6">
      <PageHeading
        title="Results"
        description="Your results per course, for the semester you select (the current semester by default)."
        backHref="/student"
        backLabel="Dashboard"
        actions={
          <>
            <CurrentSemesterBadge />
            <select
              aria-label="Semester"
              value={semesterId}
              onChange={(e) => setPicked(e.target.value)}
              className="h-9 rounded-md border border-input bg-background px-3 text-sm"
            >
              {semesters.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · {s.academicYear}
                  {s.isActive ? ' (current)' : ''}
                </option>
              ))}
              <option value="all">All semesters</option>
            </select>
          </>
        }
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
          <CardDescription>
            {data?.results.length ?? 0} courses graded
            {semesterId !== 'all' ? ` · ${semesters.find((s) => s.id === semesterId)?.name ?? ''}` : ' · all semesters'}
          </CardDescription>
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

      {examMarks.data?.finalWithheld ? (
        <div className="rounded-md border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          Final exam marks: {examMarks.data.finalWithheld}
        </div>
      ) : null}

      <div>
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <ClipboardList className="h-5 w-5" /> Released marks
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Marks for each semester, kept apart. Mid-terms, CATs, assignments and quizzes appear as soon as your lecturer
          enters them; final exams appear once the administration publishes the results.
        </p>
      </div>

      {examMarks.isLoading ? (
        <div className="space-y-2">
          {[...Array(2)].map((_, i) => (
            <Skeleton key={i} className="h-10" />
          ))}
        </div>
      ) : !examMarks.data?.semesters?.length ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">No released marks yet.</CardContent>
        </Card>
      ) : (
        examMarks.data.semesters.map((sem) => (
          <Card key={sem.id}>
            <CardHeader>
              <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                {sem.name} · {sem.academicYear}
                {sem.isActive ? <Badge>Current semester</Badge> : <Badge variant="outline">Past semester</Badge>}
              </CardTitle>
              <CardDescription>
                {sem.courses.length} course{sem.courses.length === 1 ? '' : 's'}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {sem.courses.map((c) => (
                <div key={c.course.id} className="space-y-3 rounded-lg border p-4">
                  <p className="text-sm font-semibold">
                    <span className="font-mono text-primary">{c.course.code}</span> — {c.course.title}
                  </p>
                  {c.exams.length > 0 && (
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
                            <TableCell>{e.type === 'MIDTERM' ? 'Midterm' : e.type === 'CAT' ? 'CAT' : e.type === 'ATTENDANCE' ? 'Attendance' : e.type === 'FINAL' ? 'Final exam' : e.type}</TableCell>
                            <TableCell className="text-right tabular-nums">{e.score}</TableCell>
                            <TableCell className="text-right text-muted-foreground">{e.maxMarks}</TableCell>
                            <TableCell className="text-muted-foreground">{e.date ? new Date(e.date).toLocaleDateString() : '—'}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                  {c.items.length > 0 && (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Assessment item</TableHead>
                          <TableHead className="text-right">Points</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {c.items.map((i) => (
                          <TableRow key={i.id}>
                            <TableCell>{i.name}</TableCell>
                            <TableCell className="text-right tabular-nums">{i.score} / {i.maxMarks}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}