'use client';

import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { download } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { GraduationCap, BookOpen, Download, FileText } from 'lucide-react';
import { academicHistory, type AcademicHistory } from '@/lib/registrar-api';
import { listStudents } from '@/lib/students-api';
import { PageHeading } from '@/components/page-heading';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

export default function AcademicHistoryPage() {
  const [studentId, setStudentId] = useState('');

  const students = useQuery({ queryKey: ['academics-students'], queryFn: () => listStudents({ limit: 300 }).then((r) => r.data) });
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['registrar-history', studentId],
    queryFn: () => academicHistory(studentId),
    enabled: !!studentId,
  });

  return (
    <div className="space-y-6">
      <PageHeading
        title="Academic History"
        description="Transcript and full academic record for any student."
        backHref="/registrar"
        backLabel="Registrar"
      />

      <Card>
        <CardContent className="pt-6">
          <div className="space-y-1.5">
            <label className="text-sm font-medium">Student</label>
            <select
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              className="h-9 w-full max-w-xl rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="">Select a student…</option>
              {(students.data ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.user.firstName} {s.user.lastName} ({s.studentId})
                </option>
              ))}
            </select>
          </div>
        </CardContent>
      </Card>

      {!studentId ? (
        <p className="text-sm text-muted-foreground">Select a student to view their academic record.</p>
      ) : isLoading ? (
        <div className="space-y-2">
          {[...Array(5)].map((_, i) => (
            <Skeleton key={i} className="h-16" />
          ))}
        </div>
      ) : isError ? (
        <p className="text-sm text-destructive">{(error as Error).message}</p>
      ) : data ? (
        <HistoryView history={data} />
      ) : null}
    </div>
  );
}

function HistoryView({ history }: { history: AcademicHistory }) {
  const s = history.student;
  const pdf = useMutation({
    mutationFn: () => download(`/api/v1/registrar/students/${s.id}/transcript`, `transcript-${s.studentId}.pdf`),
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <GraduationCap className="h-5 w-5" /> Profile
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Info label="Student" value={`${s.name} (${s.studentId})`} />
          <Info label="Program" value={s.academicProgram?.name ?? s.program ?? '—'} />
          <Info label="State" value={s.status} />
          <Info label="Year of study" value={s.yearOfStudy ? String(s.yearOfStudy) : '—'} />
          <Info label="Campus" value={s.campus?.name ?? '—'} />
          <Info label="Enrolled" value={s.enrollmentDate ? new Date(s.enrollmentDate).toDateString() : '—'} />
          <Info label="GPA (portal)" value={s.currentGpa != null ? s.currentGpa.toFixed(2) : '—'} />
          <Info label="Email" value={s.email} />
          <Info label="Graduation" value={history.graduation ? `Awarded ${history.graduation.degree ?? 'Degree'} (${history.graduation.classification ?? '—'})` : 'Not graduated'} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" /> Transcript
          </CardTitle>
          <CardDescription>GPA {history.transcript.gpa} · {history.transcript.totalCredits} total credits</CardDescription>
          <Button variant="outline" size="sm" className="w-fit" disabled={pdf.isPending} onClick={() => pdf.mutate()}>
            <Download /> Download PDF
          </Button>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Code</TableHead>
                <TableHead>Course</TableHead>
                <TableHead>Credits</TableHead>
                <TableHead>Score</TableHead>
                <TableHead>Grade</TableHead>
                <TableHead>Points</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {history.transcript.results.map((r) => (
                <TableRow key={r.course.code}>
                  <TableCell className="font-mono text-xs">{r.course.code}</TableCell>
                  <TableCell>{r.course.title}</TableCell>
                  <TableCell>{r.credits}</TableCell>
                  <TableCell>{r.score}</TableCell>
                  <TableCell>{r.grade ?? '—'}</TableCell>
                  <TableCell>{r.points ?? 0}</TableCell>
                </TableRow>
              ))}
              {history.transcript.results.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-muted-foreground">
                    No completed courses yet.
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BookOpen className="h-5 w-5" /> Enrollments
          </CardTitle>
          <CardDescription>{history.enrollments.length} course registrations</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Course</TableHead>
                <TableHead>Semester</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {history.enrollments.map((e) => (
                <TableRow key={e.id}>
                  <TableCell>
                    <div className="font-medium text-sm">{e.course.title}</div>
                    <div className="text-xs text-muted-foreground font-mono">{e.course.code}</div>
                  </TableCell>
                  <TableCell>{e.semesterName ?? '—'}</TableCell>
                  <TableCell>
                    <Badge variant={e.status === 'REGISTERED' ? 'default' : 'secondary'}>{e.status}</Badge>
                  </TableCell>
                </TableRow>
              ))}
              {history.enrollments.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={3} className="text-muted-foreground">
                    No enrollments.
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-1">
      <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="text-sm font-medium">{value}</div>
    </div>
  );
}