'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  finalReviewFaculties,
  finalReviewPrograms,
  finalReviewCourses,
  finalReviewCourse,
  releaseFinalExam,
} from '@/lib/exams-api';
import { PageHeading } from '@/components/page-heading';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { CheckCircle2, Megaphone, GraduationCap, Users } from 'lucide-react';

function fmtDate(d: string | null) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString();
}

export default function FinalReviewPage() {
  const qc = useQueryClient();
  const [facultyId, setFacultyId] = useState('');
  const [programId, setProgramId] = useState('');
  const [courseId, setCourseId] = useState('');

  const faculties = useQuery({ queryKey: ['final-review', 'faculties'], queryFn: finalReviewFaculties });
  const programs = useQuery({
    queryKey: ['final-review', 'programs', facultyId],
    queryFn: () => finalReviewPrograms(facultyId),
    enabled: !!facultyId,
  });
  const courses = useQuery({
    queryKey: ['final-review', 'courses', programId],
    queryFn: () => finalReviewCourses(programId),
    enabled: !!programId,
  });
  const courseView = useQuery({
    queryKey: ['final-review', 'course', courseId],
    queryFn: () => finalReviewCourse(courseId, programId || undefined),
    enabled: !!courseId,
  });

  const release = useMutation({
    mutationFn: (examId: string) => releaseFinalExam(examId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['final-review', 'course', courseId] }),
  });

  const allReleased = (courseView.data?.exams ?? []).every((e) => e.exam.released);

  return (
    <div className="space-y-6">
      <PageHeading
        backHref="/exams"
        backLabel="Examinations"
        title="Final Exam Review"
        description="Release final exam results per course — students see them only after you publish."
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <GraduationCap className="h-5 w-5" /> Select course
          </CardTitle>
          <CardDescription>Faculty → program → course, then review the final exam results and release.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1.5 text-sm">
            Faculty
            <select
              value={facultyId}
              onChange={(e) => {
                setFacultyId(e.target.value);
                setProgramId('');
                setCourseId('');
              }}
              disabled={faculties.isLoading}
              className="h-9 w-56 rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="">Select faculty</option>
              {faculties.data?.map((f) => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            Program
            <select
              value={programId}
              onChange={(e) => {
                setProgramId(e.target.value);
                setCourseId('');
              }}
              disabled={!facultyId || programs.isLoading}
              className="h-9 w-56 rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="">Select program</option>
              {programs.data?.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            Course
            <select
              value={courseId}
              onChange={(e) => setCourseId(e.target.value)}
              disabled={!programId || courses.isLoading}
              className="h-9 w-56 rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="">Select course</option>
              {courses.data?.map((c) => (
                <option key={c.id} value={c.id}>{c.code} — {c.title}</option>
              ))}
            </select>
          </label>
        </CardContent>
      </Card>

      {courseView.isFetching && <p className="text-sm text-muted-foreground">Loading results…</p>}
      {courseView.data?.exams.length === 0 && (
        <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">No final exams found for this course.</CardContent></Card>
      )}

      {courseView.data?.exams.map(({ exam, roster }) => (
        <Card key={exam.id}>
          <CardHeader>
            <div className="flex items-center justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  {exam.title}
                  <Badge variant={exam.released ? 'default' : 'outline'}>
                    {exam.released ? 'Released' : 'Under review'}
                  </Badge>
                </CardTitle>
                <CardDescription>
                  {courseView.data.course.code} · Max {exam.maxMarks} · {fmtDate(exam.date)}
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <span className="flex items-center gap-1 text-sm text-muted-foreground"><Users className="h-4 w-4" />{roster.length}</span>
                {!exam.released && (
                  <Button size="sm" onClick={() => release.mutate(exam.id)} disabled={release.isPending || release.isSuccess}>
                    <Megaphone className="mr-1.5 h-4 w-4" /> Release to students
                  </Button>
                )}
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {roster.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">No enrolled students in this program for this course.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-8"></TableHead>
                    <TableHead>Student</TableHead>
                    <TableHead>ID</TableHead>
                    <TableHead className="text-right">Score</TableHead>
                    <TableHead>Remarks</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {roster.map((r) => (
                    <TableRow key={r.studentProfileId}>
                      <TableCell>{r.score !== null && <CheckCircle2 className="h-4 w-4 text-green-600" />}</TableCell>
                      <TableCell className="font-medium">{r.name}</TableCell>
                      <TableCell className="text-muted-foreground">{r.studentId}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {r.score !== null ? `${r.score} / ${exam.maxMarks}` : '—'}
                      </TableCell>
                      <TableCell className="text-muted-foreground">{r.remarks ?? ''}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            {allReleased && (
              <p className="mt-3 flex items-center gap-1.5 text-sm text-green-700">
                <CheckCircle2 className="h-4 w-4" /> All final exams for this course have been released.
              </p>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}