'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { deleteEntity, type ListResult } from '@/lib/academics';
import { PageHeading } from '@/components/page-heading';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ConfirmDialog, type Confirmation } from '@/components/data/confirm-dialog';
import { EmptyState, ErrorState, LoadingState } from '@/components/data/states';
import { ClassDialog } from '@/components/academics/classes/class-dialog';
import { options, Pick, useRows, type ClassRow } from '@/components/academics/classes/shared';

const NONE = {
  academicYearId: '',
  semesterId: '',
  facultyId: '',
  departmentId: '',
  programId: '',
  batchId: '',
  shiftId: '',
  active: '',
};

export default function ClassesPage() {
  const qc = useQueryClient();
  const [f, setF] = useState(NONE);
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<{ record: ClassRow | null } | null>(null);
  const [confirm, setConfirm] = useState<Confirmation | null>(null);
  const set = (next: Partial<typeof NONE>) => {
    setF((old) => ({ ...old, ...next }));
    setPage(1);
  };
  useEffect(() => {
    const timer = setTimeout(() => {
      setTerm(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const years = useRows('academic-years');
  const semesters = useRows('semesters');
  const faculties = useRows('faculties');
  const departments = useRows('departments');
  const programs = useRows('programs');
  const batches = useRows('batches');
  const shifts = useRows('shifts');

  const departmentRows = departments.data?.filter((d) => !f.facultyId || d.facultyId === f.facultyId);
  const programRows = programs.data?.filter((p) =>
    f.departmentId ? p.departmentId === f.departmentId : departmentRows?.some((d) => d.id === p.departmentId),
  );
  const batchRows = batches.data?.filter((b) =>
    f.programId ? b.programId === f.programId : programRows?.some((p) => p.id === b.programId),
  );

  const list = useQuery({
    queryKey: ['classes', f, term, page],
    queryFn: () =>
      api<ListResult<ClassRow>>(
        `/api/v1/academics/classes?${new URLSearchParams({ ...f, search: term, page: String(page) })}`,
      ),
    placeholderData: keepPreviousData,
  });
  const rows = list.data?.data ?? [];
  const totalPages = Math.max(list.data?.meta.totalPages ?? 1, 1);
  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const remove = useMutation({
    mutationFn: (id: string) => deleteEntity('batch-sections', id),
    onSuccess: () => {
      toast.success('Class deleted');
      qc.invalidateQueries({ queryKey: ['classes'] });
      qc.invalidateQueries({ queryKey: ['academics-refs'] });
    },
    onError: (error: Error) => toast.error(error.message),
    onSettled: () => setConfirm(null),
  });

  return (
    <div className="space-y-6">
      <PageHeading
        title="Classes"
        description="Teaching groups of a batch, one set for each academic semester. Open a class to manage its students, courses and lecturers."
        backHref="/academics"
        backLabel="Academic Admin"
        actions={
          <Button size="sm" onClick={() => setEditing({ record: null })}>
            <Plus /> New class
          </Button>
        }
      />

      <Card className="grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-4">
        <Pick id="f-year" label="Academic year" empty="All" value={f.academicYearId} items={options(years.data)} onChange={(academicYearId) => set({ academicYearId, semesterId: '' })} />
        <Pick id="f-semester" label="Semester" empty="All" value={f.semesterId} items={options(semesters.data?.filter((s) => !f.academicYearId || s.academicYearId === f.academicYearId))} onChange={(semesterId) => set({ semesterId })} />
        <Pick id="f-faculty" label="Faculty" empty="All" value={f.facultyId} items={options(faculties.data)} onChange={(facultyId) => set({ facultyId, departmentId: '', programId: '', batchId: '' })} />
        <Pick id="f-department" label="Department" empty="All" value={f.departmentId} items={options(departmentRows)} onChange={(departmentId) => set({ departmentId, programId: '', batchId: '' })} />
        <Pick id="f-program" label="Program" empty="All" value={f.programId} items={options(programRows)} onChange={(programId) => set({ programId, batchId: '' })} />
        <Pick id="f-batch" label="Batch" empty="All" value={f.batchId} items={options(batchRows, (b) => `${b.code} — ${b.name}`)} onChange={(batchId) => set({ batchId })} />
        <Pick id="f-shift" label="Shift" empty="All" value={f.shiftId} items={options(shifts.data)} onChange={(shiftId) => set({ shiftId })} />
        <Pick id="f-active" label="Status" empty="All" value={f.active} items={[{ id: 'true', label: 'Active' }, { id: 'false', label: 'Inactive' }]} onChange={(active) => set({ active })} />
      </Card>

      <Card className="overflow-hidden">
        <div className="border-b p-3">
          <Input
            aria-label="Search classes"
            placeholder="Search by name or code…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full sm:w-64"
          />
        </div>
        {list.isLoading ? (
          <LoadingState />
        ) : list.isError ? (
          <ErrorState error={list.error} onRetry={() => list.refetch()} />
        ) : !rows.length ? (
          <EmptyState message="No classes match. Create one with “New class”." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead>Class</TableHead>
                <TableHead>Program and batch</TableHead>
                <TableHead>Semester</TableHead>
                <TableHead>Shift</TableHead>
                <TableHead>Coordinator</TableHead>
                <TableHead>Students</TableHead>
                <TableHead>Places left</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-24">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((c) => (
                <TableRow key={c.id}>
                  <TableCell>
                    <Link href={`/academics/classes/${c.id}`} className="font-medium text-primary hover:underline">
                      {c.name}
                    </Link>
                    <div className="font-mono text-xs text-muted-foreground">{c.code ?? '—'}</div>
                  </TableCell>
                  <TableCell>
                    <div>{c.batch.program.name}</div>
                    <div className="text-xs text-muted-foreground">{c.batch.name}</div>
                  </TableCell>
                  <TableCell>
                    <div>{c.semester?.name ?? 'Not set'}</div>
                    <div className="text-xs text-muted-foreground">{c.semester?.academicYear.name}</div>
                  </TableCell>
                  <TableCell>{c.shift?.name ?? '—'}</TableCell>
                  <TableCell>{c.coordinator ? `${c.coordinator.firstName} ${c.coordinator.lastName}` : '—'}</TableCell>
                  <TableCell>
                    {c.enrolled}
                    {c.capacity !== null && ` / ${c.capacity}`}
                  </TableCell>
                  <TableCell>{c.remaining ?? 'No limit'}</TableCell>
                  <TableCell>
                    <Badge variant="secondary">{c.locked ? 'Finished' : c.active ? 'Active' : 'Inactive'}</Badge>
                  </TableCell>
                  <TableCell>
                    {!c.locked && (
                      <div className="flex justify-end">
                        <Button variant="ghost" size="icon" aria-label={`Edit ${c.name}`} onClick={() => setEditing({ record: c })}>
                          <Pencil />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Delete ${c.name}`}
                          onClick={() =>
                            setConfirm({
                              title: `Delete ${c.name}?`,
                              description: 'A class with students, courses or timetable entries cannot be deleted.',
                              confirmLabel: 'Delete',
                              destructive: true,
                              run: () => remove.mutate(c.id),
                            })
                          }
                        >
                          <Trash2 />
                        </Button>
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <div className="flex items-center justify-between border-t p-3 text-sm text-muted-foreground">
          <span>{list.data?.meta.total ?? 0} classes</span>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              Previous
            </Button>
            Page {page} of {totalPages}
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
              Next
            </Button>
          </div>
        </div>
      </Card>

      <ClassDialog open={Boolean(editing)} record={editing?.record ?? null} onClose={() => setEditing(null)} />
      <ConfirmDialog request={confirm} pending={remove.isPending} onClose={() => setConfirm(null)} />
    </div>
  );
}
