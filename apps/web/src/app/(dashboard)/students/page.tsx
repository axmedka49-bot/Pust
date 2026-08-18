'use client';

import { useCallback, useEffect, useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Search, GraduationCap, ChevronLeft, ChevronRight } from 'lucide-react';
import { listStudents, StudentListRow, StudentStatus } from '@/lib/students-api';
import { assetList, listEntity } from '@/lib/academics';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

const STATUSES: StudentStatus[] = [
  'ACTIVE',
  'SUSPENDED',
  'GRADUATED',
  'ALUMNI',
  'TRANSFERRED_OUT',
  'INACTIVE',
];

interface DepartmentRow {
  id: string;
  name: string;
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
  facultyId: string | null;
  departmentId: string | null;
}

function statusVariant(status: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  switch (status) {
    case 'ACTIVE':
      return 'default';
    case 'SUSPENDED':
    case 'INACTIVE':
      return 'destructive';
    case 'GRADUATED':
    case 'ALUMNI':
      return 'outline';
    default:
      return 'secondary';
  }
}

export default function StudentsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-10 w-full" />}>
      <StudentsPageInner />
    </Suspense>
  );
}

function StudentsPageInner() {
  const searchParams = useSearchParams();
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState(searchParams.get('search') ?? '');
  const [status, setStatus] = useState<StudentStatus | ''>((searchParams.get('status') as StudentStatus) ?? '');
  const [facultyId, setFacultyId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [programId, setProgramId] = useState('');
  const [courseId, setCourseId] = useState('');
  const [page, setPage] = useState(Number(searchParams.get('page') ?? 1));

  const faculties = useQuery({ queryKey: ['students-refs-faculties'], queryFn: () => assetList('faculties') });
  const departments = useQuery({
    queryKey: ['students-refs-departments'],
    queryFn: () => listEntity<DepartmentRow>('departments', 1, 500).then((r) => r.data),
  });
  const programs = useQuery({
    queryKey: ['students-refs-programs'],
    queryFn: () => listEntity<ProgramRow>('programs', 1, 500).then((r) => r.data),
  });
  const courses = useQuery({
    queryKey: ['students-refs-courses'],
    queryFn: () => listEntity<CourseRow>('courses', 1, 1000).then((r) => r.data),
  });

  const filteredDepartments = (departments.data ?? []).filter((d) => !facultyId || d.facultyId === facultyId);
  const filteredPrograms = (programs.data ?? []).filter((p) => !departmentId || p.departmentId === departmentId);
  const filteredCourses = (courses.data ?? []).filter(
    (c) => (!facultyId || c.facultyId === facultyId) && (!departmentId || c.departmentId === departmentId),
  );

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search), 400);
    return () => clearTimeout(t);
  }, [search]);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['students', debounced, status, facultyId, departmentId, programId, courseId, page],
    queryFn: () =>
      listStudents({
        search: debounced || undefined,
        status,
        facultyId: facultyId || undefined,
        departmentId: departmentId || undefined,
        programId: programId || undefined,
        courseId: courseId || undefined,
        page,
      }),
    placeholderData: (prev) => prev,
  });

  const resetPage = useCallback(() => setPage(1), []);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Students</h1>
          <p className="text-sm text-muted-foreground">Student information, admissions and records.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search by name, ID or program..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                resetPage();
              }}
              className="w-72 pl-9"
            />
          </div>
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as StudentStatus | '');
              resetPage();
            }}
            className="h-9 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="">All statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">Faculty</label>
          <select
            value={facultyId}
            onChange={(e) => {
              setFacultyId(e.target.value);
              setDepartmentId('');
              setProgramId('');
              setCourseId('');
              resetPage();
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
          <label className="text-xs font-medium text-muted-foreground">Department</label>
          <select
            value={departmentId}
            onChange={(e) => {
              setDepartmentId(e.target.value);
              setProgramId('');
              setCourseId('');
              resetPage();
            }}
            className="h-9 rounded-md border border-input bg-background px-3 text-sm"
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
          <label className="text-xs font-medium text-muted-foreground">Program</label>
          <select
            value={programId}
            onChange={(e) => {
              setProgramId(e.target.value);
              setCourseId('');
              resetPage();
            }}
            className="h-9 rounded-md border border-input bg-background px-3 text-sm"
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
          <label className="text-xs font-medium text-muted-foreground">Course</label>
          <select
            value={courseId}
            onChange={(e) => {
              setCourseId(e.target.value);
              resetPage();
            }}
            className="h-9 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="">{facultyId || departmentId ? 'All courses in selection' : 'All courses'}</option>
            {filteredCourses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} — {c.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <GraduationCap className="h-5 w-5" /> Student records
          </CardTitle>
          <CardDescription>
            {isLoading ? 'Loading...' : `${data?.meta.total ?? 0} students`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              {[...Array(6)].map((_, i) => (
                <Skeleton key={i} className="h-10" />
              ))}
            </div>
          ) : isError ? (
            <p className="text-sm text-destructive">
              Failed to load students. {(error as Error).message}
            </p>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Student ID</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Program</TableHead>
                    <TableHead>Campus</TableHead>
                    <TableHead>GPA</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data?.data.map((s: StudentListRow) => (
                    <TableRow key={s.id}>
                      <TableCell>
                        <Link href={`/students/${s.id}`} className="font-mono text-xs text-primary hover:underline">
                          {s.studentId}
                        </Link>
                      </TableCell>
                      <TableCell>
                        <Link href={`/students/${s.id}`} className="font-medium hover:underline">
                          {s.user.firstName} {s.user.lastName}
                        </Link>
                      </TableCell>
                      <TableCell>{s.program ?? '—'}</TableCell>
                      <TableCell>{s.campus?.name ?? '—'}</TableCell>
                      <TableCell>{s.currentGpa != null ? s.currentGpa.toFixed(2) : '—'}</TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(s.status)}>{s.status}</Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              <div className="mt-4 flex items-center justify-between">
                <p className="text-sm text-muted-foreground">
                  Page {data?.meta.page ?? 1} of {data?.meta.totalPages ?? 1}
                </p>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!data || data.meta.page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft /> Prev
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!data || data.meta.page >= data.meta.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next <ChevronRight />
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}