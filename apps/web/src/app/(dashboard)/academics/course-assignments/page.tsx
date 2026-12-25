'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCw, Trash2, UserCheck } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { assetList, listAll, listEntity, createEntity, deleteEntity, type ListResult } from '@/lib/academics';
import { PageHeading } from '@/components/page-heading';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

interface LecturerRef {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
}

interface CourseAssignmentRow {
  id: string;
  course: { id: string; code: string; title: string };
  lecturer: { id: string; firstName: string; lastName: string; email: string };
  semester: { id: string; name: string; code: string };
  section: { id: string; name: string; batch: { code: string } } | null;
  createdAt: string;
}

const selectCls = 'h-9 w-full rounded-md border border-input bg-background px-3 text-sm';

export default function CourseAssignmentsPage() {
  const qc = useQueryClient();
  const [courseId, setCourseId] = useState('');
  const [lecturerId, setLecturerId] = useState('');
  const [semesterId, setSemesterId] = useState('');
  const [sectionId, setSectionId] = useState('');

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['academics', 'course-assignments'],
    queryFn: () => listEntity<CourseAssignmentRow>('course-assignments'),
  });

  const lecturers = useQuery({
    queryKey: ['timetable-lecturers'],
    queryFn: () => api<{ data: LecturerRef[] }>('/api/v1/timetable/lecturers').then((r) => r.data),
  });
  const courses = useQuery({ queryKey: ['academics-refs-courses'], queryFn: () => assetList('courses') });
  const semesters = useQuery({ queryKey: ['academics-refs-semesters'], queryFn: () => assetList('semesters') });

  const classes = useQuery({
    queryKey: ['academics-refs', 'batch-sections', 'rows'],
    queryFn: () =>
      listAll<{ id: string; name: string; semesterId: string | null; active: boolean; batchId: string }>('batch-sections'),
  });
  const batches = useQuery({ queryKey: ['academics-refs', 'batches', 'rows'], queryFn: () => listAll('batches') });
  const semesterClasses = (classes.data ?? []).filter((c) => c.active && c.semesterId === semesterId);

  const invalidate = () => qc.invalidateQueries({ queryKey: ['academics', 'course-assignments'] });

  const save = useMutation({
    mutationFn: () =>
      createEntity('course-assignments', { courseId, lecturerId, semesterId, sectionId: sectionId || undefined }),
    onSuccess: () => {
      invalidate();
      setCourseId('');
      setLecturerId('');
      setSemesterId('');
      setSectionId('');
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteEntity('course-assignments', id),
    onSuccess: invalidate,
    onError: (error: Error) => toast.error(error.message),
  });

  const canCreate = Boolean(courseId && lecturerId && semesterId);
  const rows = (data as ListResult<CourseAssignmentRow> | undefined)?.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeading
        title="Course Assignments"
        description="Assign courses to lecturers for a semester, for one class or the whole course. Lecturers see only the students they are assigned to teach."
        backHref="/academics"
        backLabel="Academic Admin"
        actions={
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={isFetching ? 'animate-spin' : ''} /> Refresh
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserCheck className="h-5 w-5" /> Assign course to lecturer
          </CardTitle>
          <CardDescription>Pick a lecturer, a course and a semester. Choose a class to limit the lecturer to it.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="lecturer">Lecturer</Label>
              <select id="lecturer" value={lecturerId} onChange={(e) => setLecturerId(e.target.value)} className={selectCls}>
                <option value="">Select lecturer…</option>
                {(lecturers.data ?? []).map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.firstName} {l.lastName}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="course">Course</Label>
              <select id="course" value={courseId} onChange={(e) => setCourseId(e.target.value)} className={selectCls}>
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
              <select id="semester" value={semesterId} onChange={(e) => {
                setSemesterId(e.target.value);
                setSectionId('');
              }} className={selectCls}>
                <option value="">Select semester…</option>
                {(semesters.data ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="class">Class</Label>
              <select id="class" value={sectionId} disabled={!semesterId} onChange={(e) => setSectionId(e.target.value)} className={selectCls}>
                <option value="">Whole course (all classes)</option>
                {semesterClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {batches.data?.find((b) => b.id === c.batchId)?.code} {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="mt-4 flex items-center gap-2">
            <Button size="sm" onClick={() => save.mutate()} disabled={save.isPending || !canCreate}>
              {save.isPending ? 'Assigning…' : 'Assign'}
            </Button>
            {save.isError ? <span className="text-sm text-destructive">{(save.error as Error).message}</span> : null}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Assignments</CardTitle>
          <CardDescription>{isLoading ? 'Loading…' : `${(data as ListResult<CourseAssignmentRow> | undefined)?.meta.total ?? 0} assignments`}</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              {[...Array(4)].map((_, i) => (
                <Skeleton key={i} className="h-10" />
              ))}
            </div>
          ) : isError ? (
            <p className="text-sm text-destructive">Failed to load. {(error as Error).message}</p>
          ) : rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">No assignments yet. Assign a course to a lecturer above.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Course</TableHead>
                  <TableHead>Lecturer</TableHead>
                  <TableHead>Semester</TableHead>
                  <TableHead>Class</TableHead>
                  <TableHead className="w-24">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>
                      <div className="font-medium text-sm">{r.course.title}</div>
                      <div className="text-xs text-muted-foreground font-mono">{r.course.code}</div>
                    </TableCell>
                    <TableCell>
                      <div className="font-medium text-sm">{r.lecturer.firstName} {r.lecturer.lastName}</div>
                      <div className="text-xs text-muted-foreground">{r.lecturer.email}</div>
                    </TableCell>
                    <TableCell>
                      <div className="font-medium text-sm">{r.semester.name}</div>
                      <div className="text-xs text-muted-foreground font-mono">{r.semester.code}</div>
                    </TableCell>
                    <TableCell className="text-sm">
                      {r.section ? `${r.section.batch.code} ${r.section.name}` : 'Whole course'}
                    </TableCell>
                    <TableCell>
                      <Button variant="ghost" size="sm" onClick={() => remove.mutate(r.id)} disabled={remove.isPending}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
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
