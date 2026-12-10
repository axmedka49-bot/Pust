'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRightCircle, CheckCircle2, ChevronLeft, ChevronRight, Filter, Users } from 'lucide-react';
import { api } from '@/lib/api';
import { assetList } from '@/lib/academics';
import { PageHeading } from '@/components/page-heading';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';

interface PromoteResult {
  promoted: number;
  skipped: number;
  fromSemester: string;
  toSemester: string;
  message: string;
}

interface PreviewStudent {
  id: string;
  studentId: string;
  firstName: string;
  lastName: string;
  yearOfStudy: number | null;
  program: string | null;
  programCode: string | null;
  department: string | null;
  faculty: string | null;
  currentSemesterStatus: string | null;
}

interface PaginatedResult<T> {
  data: T[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

interface AcademicYear { id: string; name: string; isCurrent: boolean }
interface Semester { id: string; name: string; code: string; academicYearId: string; isActive: boolean }
interface Faculty { id: string; code: string; name: string }
interface Department { id: string; code: string; name: string; facultyId: string }
interface Program { id: string; code: string; name: string; departmentId: string }
interface ListResult<T> { data: T[]; meta: { total: number } }

const selectCls = 'h-9 w-full rounded-md border border-input bg-background px-3 text-sm';
const PAGE_SIZE = 20;

export default function SemesterPromotionPage() {
  const qc = useQueryClient();
  const [academicYearId, setAcademicYearId] = useState('');
  const [fromSemesterId, setFromSemesterId] = useState('');
  const [toSemesterId, setToSemesterId] = useState('');
  const [facultyId, setFacultyId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [programId, setProgramId] = useState('');
  const [batchId, setBatchId] = useState('');
  const [shiftId, setShiftId] = useState('');
  const [incrementYear, setIncrementYear] = useState(false);
  const [result, setResult] = useState<PromoteResult | null>(null);
  const [page, setPage] = useState(1);

  // Data fetching
  const academicYears = useQuery({
    queryKey: ['acad-years'],
    queryFn: () => api<ListResult<AcademicYear>>('/api/v1/academics/academic-years?limit=100').then(r => r.data),
  });

  const allSemesters = useQuery({
    queryKey: ['all-semesters'],
    queryFn: () => api<ListResult<Semester>>('/api/v1/academics/semesters?limit=100').then(r => r.data),
  });

  const faculties = useQuery({
    queryKey: ['acad-faculties'],
    queryFn: () => api<ListResult<Faculty>>('/api/v1/academics/faculties?limit=100').then(r => r.data),
  });

  const departments = useQuery({
    queryKey: ['acad-departments'],
    queryFn: () => api<ListResult<Department>>('/api/v1/academics/departments?limit=100').then(r => r.data),
  });

  const programs = useQuery({
    queryKey: ['acad-programs'],
    queryFn: () => api<ListResult<Program>>('/api/v1/academics/programs?limit=100').then(r => r.data),
  });

  const batches = useQuery({ queryKey: ['academics-refs-batches'], queryFn: () => assetList('batches') });
  const shifts = useQuery({ queryKey: ['academics-refs-shifts'], queryFn: () => assetList('shifts') });

  // Cascading filters
  const filteredSemesters = (allSemesters.data ?? []).filter(
    s => !academicYearId || s.academicYearId === academicYearId
  );
  const filteredDepartments = (departments.data ?? []).filter(
    d => !facultyId || d.facultyId === facultyId
  );
  const filteredPrograms = (programs.data ?? []).filter(
    p => !departmentId || p.departmentId === departmentId
  ).filter(
    p => !facultyId || filteredDepartments.some(d => d.id === p.departmentId)
  );

  // Build preview query params
  const hasFilter = !!(programId || departmentId || facultyId || batchId || shiftId);

  // Preview students (paginated)
  const preview = useQuery({
    queryKey: ['promote-preview', programId, departmentId, facultyId, batchId, shiftId, fromSemesterId, page],
    queryFn: () => {
      const params = new URLSearchParams();
      if (programId) params.set('programId', programId);
      else if (departmentId) params.set('departmentId', departmentId);
      else if (facultyId) params.set('facultyId', facultyId);
      if (fromSemesterId) params.set('fromSemesterId', fromSemesterId);
      if (batchId) params.set('batchId', batchId);
      if (shiftId) params.set('shiftId', shiftId);
      params.set('page', String(page));
      params.set('limit', String(PAGE_SIZE));
      return api<PaginatedResult<PreviewStudent>>(
        `/api/v1/academics/semester-enrollments/promote/preview?${params.toString()}`
      );
    },
    enabled: hasFilter,
  });

  const students = preview.data?.data ?? [];
  const totalStudents = preview.data?.meta?.total ?? 0;
  const totalPages = preview.data?.meta?.totalPages ?? 1;

  // Promote mutation
  const promote = useMutation({
    mutationFn: () =>
      api<PromoteResult>('/api/v1/academics/semester-enrollments/promote', {
        method: 'POST',
        body: {
          fromSemesterId,
          toSemesterId,
          programId: programId || undefined,
          departmentId: (!programId && departmentId) ? departmentId : undefined,
          facultyId: (!programId && !departmentId && facultyId) ? facultyId : undefined,
          incrementYear,
          batchId: batchId || undefined,
          shiftId: shiftId || undefined,
        },
      }),
    onSuccess: (res) => {
      setResult(res);
      qc.invalidateQueries({ queryKey: ['promote-preview'] });
    },
  });

  const canPromote = fromSemesterId && toSemesterId && fromSemesterId !== toSemesterId && hasFilter && totalStudents > 0;

  return (
    <div className="space-y-6">
      <PageHeading
        title="Semester Promotion"
        description="Move students from one semester to the next. Select filters to find students, then promote them in bulk."
        backHref="/academics"
        backLabel="Academic Admin"
      />

      {/* Filters */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Filter className="h-5 w-5" /> Filters
          </CardTitle>
          <CardDescription>
            Use cascading filters to narrow down which students to promote.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {/* Academic Year */}
            <div className="space-y-1.5">
              <Label htmlFor="acad-year">Academic Year</Label>
              <select
                id="acad-year"
                value={academicYearId}
                onChange={e => { setAcademicYearId(e.target.value); setFromSemesterId(''); setToSemesterId(''); setResult(null); }}
                className={selectCls}
              >
                <option value="">All years</option>
                {(academicYears.data ?? []).map(ay => (
                  <option key={ay.id} value={ay.id}>
                    {ay.name} {ay.isCurrent ? '(current)' : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* From Semester */}
            <div className="space-y-1.5">
              <Label htmlFor="from-sem">From Semester (current)</Label>
              <select
                id="from-sem"
                value={fromSemesterId}
                onChange={e => { setFromSemesterId(e.target.value); setResult(null); }}
                className={selectCls}
              >
                <option value="">Select semester…</option>
                {filteredSemesters.map(s => (
                  <option key={s.id} value={s.id}>
                    {s.name} {s.isActive ? '(active)' : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* To Semester */}
            <div className="space-y-1.5">
              <Label htmlFor="to-sem">To Semester (next)</Label>
              <select
                id="to-sem"
                value={toSemesterId}
                onChange={e => { setToSemesterId(e.target.value); setResult(null); }}
                className={selectCls}
              >
                <option value="">Select semester…</option>
                {(allSemesters.data ?? []).filter(s => s.id !== fromSemesterId).map(s => (
                  <option key={s.id} value={s.id}>
                    {s.name} {s.isActive ? '(active)' : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* Faculty */}
            <div className="space-y-1.5">
              <Label htmlFor="faculty">Faculty</Label>
              <select
                id="faculty"
                value={facultyId}
                onChange={e => { setFacultyId(e.target.value); setDepartmentId(''); setProgramId(''); setPage(1); setResult(null); }}
                className={selectCls}
              >
                <option value="">Select faculty…</option>
                {(faculties.data ?? []).map(f => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>
            </div>

            {/* Department */}
            <div className="space-y-1.5">
              <Label htmlFor="dept">Department</Label>
              <select
                id="dept"
                value={departmentId}
                onChange={e => { setDepartmentId(e.target.value); setProgramId(''); setPage(1); setResult(null); }}
                className={selectCls}
              >
                <option value="">All departments</option>
                {filteredDepartments.map(d => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>

            {/* Program */}
            <div className="space-y-1.5">
              <Label htmlFor="prog">Program</Label>
              <select
                id="prog"
                value={programId}
                onChange={e => { setProgramId(e.target.value); setPage(1); setResult(null); }}
                className={selectCls}
              >
                <option value="">All programs</option>
                {filteredPrograms.map(p => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="batch">Batch</Label>
              <select
                id="batch"
                value={batchId}
                onChange={e => { setBatchId(e.target.value); setPage(1); setResult(null); }}
                className={selectCls}
              >
                <option value="">All batches</option>
                {(batches.data ?? []).map(o => (
                  <option key={o.id} value={o.id}>{o.label}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="shift">Shift</Label>
              <select
                id="shift"
                value={shiftId}
                onChange={e => { setShiftId(e.target.value); setPage(1); setResult(null); }}
                className={selectCls}
              >
                <option value="">All shifts</option>
                {(shifts.data ?? []).map(o => (
                  <option key={o.id} value={o.id}>{o.label}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Increment year option */}
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="inc-year"
              checked={incrementYear}
              onChange={e => setIncrementYear(e.target.checked)}
              className="h-4 w-4 rounded border-input"
            />
            <Label htmlFor="inc-year" className="text-sm font-normal">
              Increment year of study (use when promoting between academic years, not between semesters of the same year)
            </Label>
          </div>
        </CardContent>
      </Card>

      {/* Student Preview */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5" /> Students to Promote
          </CardTitle>
          <CardDescription>
            {!hasFilter
              ? 'Select a faculty, department, program, batch or shift above to see students.'
              : preview.isLoading
                ? 'Loading students…'
                : `${totalStudents} active student(s) found — showing page ${page} of ${totalPages}`}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!hasFilter ? (
            <p className="text-sm text-muted-foreground">
              Choose a faculty, department, program, batch or shift filter to see eligible students.
            </p>
          ) : preview.isLoading ? (
            <div className="space-y-2">
              {[...Array(5)].map((_, i) => <Skeleton key={i} className="h-8" />)}
            </div>
          ) : students.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No active students found for the selected filters.
            </p>
          ) : (
            <>
              <div className="overflow-auto rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Student ID</TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead>Program</TableHead>
                      <TableHead>Year</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {students.map(s => (
                      <TableRow key={s.id}>
                        <TableCell className="font-mono text-sm">{s.studentId}</TableCell>
                        <TableCell className="font-medium">{s.firstName} {s.lastName}</TableCell>
                        <TableCell>
                          <div className="text-sm">{s.programCode ?? '—'}</div>
                          <div className="text-xs text-muted-foreground">{s.department}</div>
                        </TableCell>
                        <TableCell>Year {s.yearOfStudy ?? '?'}</TableCell>
                        <TableCell>
                          {s.currentSemesterStatus ? (
                            <Badge variant={s.currentSemesterStatus === 'ENROLLED' ? 'default' : 'secondary'}>
                              {s.currentSemesterStatus}
                            </Badge>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between pt-2">
                  <span className="text-sm text-muted-foreground">
                    Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, totalStudents)} of {totalStudents}
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage(p => Math.max(1, p - 1))}
                      disabled={page <= 1}
                    >
                      <ChevronLeft className="h-4 w-4" /> Previous
                    </Button>
                    <span className="text-sm">
                      Page {page} of {totalPages}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                      disabled={page >= totalPages}
                    >
                      Next <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}

              {/* Promote action */}
              <div className="flex flex-wrap items-center gap-3 pt-2 border-t">
                <Button
                  size="lg"
                  onClick={() => promote.mutate()}
                  disabled={!canPromote || promote.isPending}
                >
                  <ArrowRightCircle className="mr-2 h-4 w-4" />
                  {promote.isPending
                    ? 'Promoting…'
                    : `Promote all ${totalStudents} student${totalStudents === 1 ? '' : 's'}`}
                </Button>
                {!fromSemesterId && (
                  <span className="text-sm text-amber-600">Select the source semester</span>
                )}
                {!toSemesterId && fromSemesterId && (
                  <span className="text-sm text-amber-600">Select the target semester</span>
                )}
                {fromSemesterId === toSemesterId && fromSemesterId && (
                  <span className="text-sm text-destructive">Source and target must be different</span>
                )}
                {promote.isError && (
                  <span className="text-sm text-destructive">{(promote.error as Error).message}</span>
                )}
              </div>
            </>
          )}

          {/* Success result */}
          {result && (
            <div className="rounded-md border border-green-200 bg-green-50 p-4 dark:border-green-800 dark:bg-green-950">
              <div className="flex items-center gap-2 text-green-700 dark:text-green-300">
                <CheckCircle2 className="h-5 w-5" />
                <span className="font-medium">Promotion Complete</span>
              </div>
              <p className="mt-1 text-sm text-green-600 dark:text-green-400">{result.message}</p>
              <div className="mt-2 flex gap-4 text-sm">
                <span><strong>{result.promoted}</strong> promoted</span>
                <span><strong>{result.skipped}</strong> skipped (already in target)</span>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
