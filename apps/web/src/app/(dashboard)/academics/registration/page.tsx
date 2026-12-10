'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ClipboardCheck, Search, Users, XCircle } from 'lucide-react';
import { api } from '@/lib/api';
import { assetList } from '@/lib/academics';
import { listStudents } from '@/lib/students-api';
import { PageHeading } from '@/components/page-heading';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

interface RegistrationRow {
  id: string;
  status: string;
  studentProfile: { id: string; studentId: string; user: { firstName: string; lastName: string } };
  course: { code: string; title: string };
  semesterRef: { id: string; name: string } | null;
}

interface BulkResult {
  students: number;
  courses: number;
  blocked?: number;
  created: number;
  reactivated: number;
}

const selectCls = 'h-9 w-full rounded-md border border-input bg-background px-3 text-sm';

export default function RegistrationPage() {
  const qc = useQueryClient();
  const [programId, setProgramId] = useState('');
  const [courseId, setCourseId] = useState('');
  const [semesterId, setSemesterId] = useState('');
  const [year, setYear] = useState('');
  const [studentSearch, setStudentSearch] = useState('');
  const [regSearch, setRegSearch] = useState('');
  const [lastResult, setLastResult] = useState<BulkResult | null>(null);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['registrations'],
    queryFn: () => api<{ data: RegistrationRow[] }>('/api/v1/academics/registrations').then((r) => r.data),
  });

  const programs = useQuery({ queryKey: ['academics-refs-programs'], queryFn: () => assetList('programs') });
  const semesters = useQuery({ queryKey: ['academics-refs-semesters'], queryFn: () => assetList('semesters') });
  const courses = useQuery({ queryKey: ['academics-refs-courses'], queryFn: () => assetList('courses') });

  const programStudents = useQuery({
    queryKey: ['academics-program-students', programId],
    queryFn: () => listStudents({ programId, status: 'ACTIVE', limit: 500 }).then((r) => r.data),
    enabled: !!programId,
  });

  // Students of the selected program already REGISTERED on the selected course.
  const roster = useQuery({
    queryKey: ['academics-course-roster', programId, courseId],
    queryFn: () =>
      api<{ data: RegistrationRow[] }>(
        `/api/v1/academics/registrations?programId=${programId}&courseId=${courseId}&status=REGISTERED`,
      ).then((r) => r.data),
    enabled: !!programId && !!courseId,
  });

  const bulkEnroll = useMutation({
    mutationFn: () =>
      api<BulkResult>('/api/v1/academics/registrations/bulk', {
        method: 'POST',
        body: { programId, courseIds: [courseId], semesterId: semesterId || undefined, yearOfStudy: year ? Number(year) : undefined },
      }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['registrations'] });
      qc.invalidateQueries({ queryKey: ['academics-course-roster'] });
      setLastResult(res);
    },
  });

  const drop = useMutation({
    mutationFn: (id: string) => api(`/api/v1/academics/registrations/${id}/drop`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['registrations'] }),
  });

  const studentRows = programStudents.data ?? [];
  // Already-enrolled students can never be enrolled again — only the rest are available.
  const enrolledIds = new Set((roster.data ?? []).map((r) => r.studentProfile.id));
  const yearNum = year ? Number(year) : null;
  // Years actually present in this program's students, so the filter never offers an impossible choice.
  const yearOptions = [...new Set(studentRows.map((s) => s.yearOfStudy).filter((y): y is number => y != null))].sort((a, b) => a - b);
  const candidates = (courseId ? studentRows.filter((s) => !enrolledIds.has(s.id)) : studentRows).filter(
    (s) => yearNum === null || s.yearOfStudy === yearNum,
  );
  const searchLower = studentSearch.trim().toLowerCase();
  const visibleStudents = searchLower
    ? candidates.filter(
        (s) =>
          s.studentId.toLowerCase().includes(searchLower) ||
          `${s.user.firstName} ${s.user.lastName}`.toLowerCase().includes(searchLower),
      )
    : candidates;

  const regSearchLower = regSearch.trim().toLowerCase();
  const visibleRegistrations = regSearchLower
    ? (data ?? []).filter(
        (r) =>
          r.studentProfile.studentId.toLowerCase().includes(regSearchLower) ||
          `${r.studentProfile.user.firstName} ${r.studentProfile.user.lastName}`.toLowerCase().includes(regSearchLower) ||
          r.course.code.toLowerCase().includes(regSearchLower) ||
          r.course.title.toLowerCase().includes(regSearchLower),
      )
    : (data ?? []);

  const listLoading = courseId ? programStudents.isLoading || roster.isLoading : programStudents.isLoading;

  return (
    <div className="space-y-6">
      <PageHeading
        title="Course Registration"
        description="Enroll a whole program's students to courses, or drop registrations individually."
        backHref="/academics"
        backLabel="Academic Admin"
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5" /> Enroll by program
          </CardTitle>
          <CardDescription>
            Pick a program to see its active students, optionally narrow them down by year of study, choose a course and a
            semester, then enroll everyone listed at once.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="program">Program</Label>
              <select id="program" value={programId} onChange={(e) => { setProgramId(e.target.value); setYear(''); setLastResult(null); }} className={selectCls}>
                <option value="">Select program…</option>
                {(programs.data ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="year">Year of study</Label>
              <select
                id="year"
                value={year}
                onChange={(e) => { setYear(e.target.value); setLastResult(null); }}
                disabled={!programId}
                className={selectCls}
              >
                <option value="">All years</option>
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    Year {y}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="course">Course</Label>
              <select id="course" value={courseId} onChange={(e) => { setCourseId(e.target.value); setLastResult(null); }} className={selectCls}>
                <option value="">Select course…</option>
                {(courses.data ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="semester">Semester</Label>
              <select id="semester" value={semesterId} onChange={(e) => setSemesterId(e.target.value)} className={selectCls}>
                <option value="">Current semester</option>
                {(semesters.data ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {programId ? (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-medium">
                  {courseId ? 'Students available to enroll' : 'Active students in this program'}
                  {yearNum !== null ? ` — Year ${yearNum}` : ''}{' '}
                  <span className="text-muted-foreground">
                    {listLoading ? '(loading…)' : `(${candidates.length})`}
                  </span>
                </div>
                <div className="relative w-full sm:w-64">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search student…"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    className="pl-8"
                  />
                </div>
              </div>
              {listLoading ? (
                <div className="space-y-2">
                  {[...Array(3)].map((_, i) => (
                    <Skeleton key={i} className="h-8" />
                  ))}
                </div>
              ) : visibleStudents.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {searchLower
                    ? 'No students match your search.'
                    : courseId
                      ? 'All active students are already enrolled on this course.'
                      : yearNum !== null
                        ? 'No active students in this year for this program.'
                        : 'No active students registered on this program.'}
                </p>
              ) : (
                <div className="max-h-56 overflow-auto rounded-md border border-input">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Student</TableHead>
                        <TableHead>Year</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {visibleStudents.map((s) => (
                        <TableRow key={s.id}>
                          <TableCell>
                            <div className="font-medium text-sm">
                              {s.user.firstName} {s.user.lastName}
                            </div>
                            <div className="text-xs text-muted-foreground font-mono">{s.studentId}</div>
                          </TableCell>
                          <TableCell>{s.yearOfStudy ?? '—'}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              onClick={() => bulkEnroll.mutate()}
              disabled={bulkEnroll.isPending || !programId || !courseId || candidates.length === 0}
            >
              {bulkEnroll.isPending
                ? 'Enrolling…'
                : `Enroll ${candidates.length} student${candidates.length === 1 ? '' : 's'}`}
            </Button>
            {courseId && enrolledIds.size > 0 ? (
              <span className="text-sm text-muted-foreground">
                {enrolledIds.size} already enrolled — shown in Registrations below.
              </span>
            ) : null}
            {bulkEnroll.isError ? (
              <span className="text-sm text-destructive">{(bulkEnroll.error as Error).message}</span>
            ) : null}
            {lastResult ? (
              <span className="text-sm text-muted-foreground">
                Done: {lastResult.created} new, {lastResult.reactivated} re-activated across {lastResult.students} students.{lastResult.blocked ? ` ${lastResult.blocked} skipped: not cleared to register for the semester.` : ''}
              </span>
            ) : null}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5" /> Registrations
          </CardTitle>
          <CardDescription>{isLoading ? 'Loading…' : `${data?.length ?? 0} registrations — drop individually below`}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search student or course…"
              value={regSearch}
              onChange={(e) => setRegSearch(e.target.value)}
              className="pl-8"
            />
          </div>
          {isLoading ? (
            <div className="space-y-2">
              {[...Array(6)].map((_, i) => (
                <Skeleton key={i} className="h-10" />
              ))}
            </div>
          ) : isError ? (
            <p className="text-sm text-destructive">Failed to load. {(error as Error).message}</p>
          ) : visibleRegistrations.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {regSearchLower ? 'No registrations match your search.' : 'No registrations yet.'}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student</TableHead>
                  <TableHead>Course</TableHead>
                  <TableHead>Semester</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-24">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleRegistrations.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>
                      <div className="font-medium text-sm">{r.studentProfile.user.firstName} {r.studentProfile.user.lastName}</div>
                      <div className="text-xs text-muted-foreground font-mono">{r.studentProfile.studentId}</div>
                    </TableCell>
                    <TableCell>
                      <div className="font-medium text-sm">{r.course.title}</div>
                      <div className="text-xs text-muted-foreground font-mono">{r.course.code}</div>
                    </TableCell>
                    <TableCell>{r.semesterRef?.name ?? '—'}</TableCell>
                    <TableCell>
                      <Badge variant={r.status === 'REGISTERED' ? 'default' : 'secondary'}>{r.status}</Badge>
                    </TableCell>
                    <TableCell>
                      {r.status !== 'DROPPED' ? (
                        <Button variant="ghost" size="sm" onClick={() => drop.mutate(r.id)} disabled={drop.isPending}>
                          <XCircle className="h-4 w-4 text-destructive" /> Drop
                        </Button>
                      ) : (
                        <span className="text-xs text-muted-foreground">Dropped</span>
                      )}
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
