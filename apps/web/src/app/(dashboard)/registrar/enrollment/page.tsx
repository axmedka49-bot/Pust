'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ClipboardCheck, Search, UserPlus, XCircle } from 'lucide-react';
import { listEnrollments, enrollStudent, dropEnrollment, type EnrollmentRow } from '@/lib/registrar-api';
import { assetList, listEntity } from '@/lib/academics';
import { listStudents } from '@/lib/students-api';
import { PageHeading } from '@/components/page-heading';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

interface DepartmentRow {
  id: string;
  name: string;
  code: string;
  facultyId: string | null;
}

interface ProgramRow {
  id: string;
  code: string;
  name: string;
  departmentId: string | null;
}

interface CourseRow {
  id: string;
  code: string;
  title: string;
  credits: number;
  facultyId: string | null;
  departmentId: string | null;
}

export default function EnrollmentPage() {
  return (
    <Suspense fallback={<Skeleton className="h-10 w-full" />}>
      <EnrollmentInner />
    </Suspense>
  );
}

function EnrollmentInner() {
  const sp = useSearchParams();
  const qc = useQueryClient();
  const [search, setSearch] = useState(sp.get('search') ?? '');
  const [intakeYear, setIntakeYear] = useState('');
  const [facultyId, setFacultyId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [programId, setProgramId] = useState('');
  const [regFacultyId, setRegFacultyId] = useState('');
  const [regDepartmentId, setRegDepartmentId] = useState('');
  const [regCourseId, setRegCourseId] = useState('');
  const [studentId, setStudentId] = useState('');
  const [courseId, setCourseId] = useState('');
  const [semesterId, setSemesterId] = useState('');

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['registrar-enrollments', search, regFacultyId, regDepartmentId, regCourseId],
    queryFn: () =>
      listEnrollments({
        search: search || undefined,
        limit: 100,
        facultyId: regFacultyId || undefined,
        departmentId: regDepartmentId || undefined,
        courseId: regCourseId || undefined,
      }),
  });

  const students = useQuery({
    queryKey: ['enroll-students'],
    queryFn: () => listStudents({ limit: 1000 }).then((r) => r.data),
  });
  const faculties = useQuery({ queryKey: ['academics-refs-faculties'], queryFn: () => assetList('faculties') });
  const departments = useQuery({
    queryKey: ['enroll-departments'],
    queryFn: () => listEntity<DepartmentRow>('departments', 1, 500).then((r) => r.data),
  });
  const programs = useQuery({
    queryKey: ['enroll-programs'],
    queryFn: () => listEntity<ProgramRow>('programs', 1, 500).then((r) => r.data),
  });
  const courses = useQuery({
    queryKey: ['enroll-courses'],
    queryFn: () => listEntity<CourseRow>('courses', 1, 1000).then((r) => r.data),
  });
  const semesters = useQuery({ queryKey: ['academics-refs-semesters'], queryFn: () => assetList('semesters') });

  const intakeYears = Array.from(
    new Set((students.data ?? []).map((s) => s.intakeYear).filter((y): y is string => Boolean(y))),
  ).sort();

  const filteredStudents = (students.data ?? []).filter(
    (s) => (!intakeYear || s.intakeYear === intakeYear) && (!programId || s.programId === programId),
  );

  const filteredDepartments = (departments.data ?? []).filter((d) => !facultyId || d.facultyId === facultyId);

  const filteredPrograms = (programs.data ?? []).filter((p) => !departmentId || p.departmentId === departmentId);

  const selectedProgram = (programs.data ?? []).find((p) => p.id === programId);

  const filteredCourses = (courses.data ?? []).filter(
    (c) =>
      (!facultyId || c.facultyId === facultyId) &&
      (!departmentId || c.departmentId === departmentId) &&
      (!programId || c.departmentId === selectedProgram?.departmentId),
  );

  const filteredRegDepartments = (departments.data ?? []).filter((d) => !regFacultyId || d.facultyId === regFacultyId);

  const filteredRegCourses = (courses.data ?? []).filter(
    (c) => (!regFacultyId || c.facultyId === regFacultyId) && (!regDepartmentId || c.departmentId === regDepartmentId),
  );

  const invalidate = () => qc.invalidateQueries({ queryKey: ['registrar-enrollments'] });
  const enroll = useMutation({
    mutationFn: () => enrollStudent({ studentProfileId: studentId, courseId, semesterId: semesterId || undefined }),
    onSuccess: () => {
      setStudentId('');
      setCourseId('');
      setSemesterId('');
      invalidate();
    },
  });
  const drop = useMutation({ mutationFn: dropEnrollment, onSuccess: invalidate });

  return (
    <div className="space-y-6">
      <PageHeading
        title="Enrollment"
        description="Course registration, add/drop across the institution."
        backHref="/registrar"
        backLabel="Registrar"
        actions={
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input placeholder="Search by student or course..." value={search} onChange={(e) => setSearch(e.target.value)} className="w-64 pl-9" />
          </div>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserPlus className="h-5 w-5" /> Register student to course
          </CardTitle>
          <CardDescription>
            Filter by program / intake year to find students, and by faculty / department / program to find the courses to assign.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Intake year</Label>
              <select
                value={intakeYear}
                onChange={(e) => {
                  setIntakeYear(e.target.value);
                  setStudentId('');
                }}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="">All intake years</option>
                {intakeYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Student</Label>
              <select value={studentId} onChange={(e) => setStudentId(e.target.value)} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm">
                <option value="">Select student…</option>
                {filteredStudents.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.user.firstName} {s.user.lastName} ({s.studentId})
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Faculty</Label>
              <select
                value={facultyId}
                onChange={(e) => {
                  setFacultyId(e.target.value);
                  setDepartmentId('');
                  setProgramId('');
                  setCourseId('');
                }}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="">All faculties</option>
                {(faculties.data ?? []).map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Department</Label>
              <select
                value={departmentId}
                onChange={(e) => {
                  setDepartmentId(e.target.value);
                  setProgramId('');
                  setCourseId('');
                }}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="">{facultyId ? 'All departments in faculty' : 'All departments'}</option>
                {filteredDepartments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Program</Label>
              <select
                value={programId}
                onChange={(e) => {
                  setProgramId(e.target.value);
                  setStudentId('');
                  setCourseId('');
                }}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="">{departmentId ? 'All programs in department' : 'All programs'}</option>
                {filteredPrograms.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Course to assign</Label>
              <select value={courseId} onChange={(e) => setCourseId(e.target.value)} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm">
                <option value="">Select course…</option>
                {filteredCourses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Semester</Label>
              <select value={semesterId} onChange={(e) => setSemesterId(e.target.value)} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm">
                <option value="">Current semester</option>
                {(semesters.data ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="mt-4 flex items-center gap-2">
            <Button size="sm" onClick={() => enroll.mutate()} disabled={enroll.isPending || !studentId || !courseId}>
              {enroll.isPending ? 'Registering…' : 'Register'}
            </Button>
            {enroll.isError ? <span className="text-sm text-destructive">{(enroll.error as Error).message}</span> : null}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5" /> Current registrations
          </CardTitle>
          <CardDescription>{isLoading ? 'Loading…' : `${data?.meta.total ?? 0} registrations`}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="mb-4 flex flex-wrap items-end gap-3">
            <div className="space-y-1.5">
              <Label>Faculty</Label>
              <select
                value={regFacultyId}
                onChange={(e) => {
                  setRegFacultyId(e.target.value);
                  setRegDepartmentId('');
                  setRegCourseId('');
                }}
                className="h-9 rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="">All faculties</option>
                {(faculties.data ?? []).map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Department</Label>
              <select
                value={regDepartmentId}
                onChange={(e) => {
                  setRegDepartmentId(e.target.value);
                  setRegCourseId('');
                }}
                className="h-9 rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="">{regFacultyId ? 'All departments in faculty' : 'All departments'}</option>
                {filteredRegDepartments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Course</Label>
              <select
                value={regCourseId}
                onChange={(e) => setRegCourseId(e.target.value)}
                className="h-9 rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="">{regFacultyId || regDepartmentId ? 'All courses in selection' : 'All courses'}</option>
                {filteredRegCourses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.title}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {isLoading ? (
            <div className="space-y-2">
              {[...Array(6)].map((_, i) => (
                <Skeleton key={i} className="h-12" />
              ))}
            </div>
          ) : error ? (
            <p className="text-sm text-destructive">{(error as Error).message}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student</TableHead>
                  <TableHead>Course</TableHead>
                  <TableHead>Semester</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-20">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(data?.data ?? []).map((r: EnrollmentRow) => (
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
                          <XCircle className="h-4 w-4 text-destructive" />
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