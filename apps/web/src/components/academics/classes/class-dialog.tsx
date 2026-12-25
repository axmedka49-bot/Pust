'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { createEntity, updateEntity } from '@/lib/academics';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { isOpenSemester, options, Pick, useLecturers, useRows, type ClassRow } from './shared';

const EMPTY = {
  academicYearId: '',
  semesterId: '',
  facultyId: '',
  departmentId: '',
  programId: '',
  batchId: '',
  name: '',
  code: '',
  shiftId: '',
  capacity: '',
  coordinatorId: '',
  active: true,
};

/** Creates or edits a class. `batchId` presets and locks the batch, as on a batch page. */
export function ClassDialog({
  open,
  record,
  batchId,
  onClose,
}: {
  open: boolean;
  record: ClassRow | null;
  batchId?: string;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [v, setV] = useState(EMPTY);
  const set = (next: Partial<typeof EMPTY>) => setV((old) => ({ ...old, ...next }));

  const years = useRows('academic-years');
  const semesters = useRows('semesters');
  const faculties = useRows('faculties');
  const departments = useRows('departments');
  const programs = useRows('programs');
  const batches = useRows('batches');
  const shifts = useRows('shifts');
  const lecturers = useLecturers();

  const save = useMutation({
    mutationFn: () => {
      const data = {
        batchId: v.batchId,
        semesterId: v.semesterId,
        name: v.name,
        code: v.code,
        shiftId: v.shiftId || null,
        coordinatorId: v.coordinatorId || null,
        capacity: v.capacity,
        active: v.active,
      };
      return record ? updateEntity('batch-sections', record.id, data) : createEntity('batch-sections', data);
    },
    onSuccess: () => {
      toast.success('Class saved');
      for (const key of ['classes', 'class', 'batch-detail', 'academics-refs']) {
        qc.invalidateQueries({ queryKey: [key] });
      }
      onClose();
    },
  });
  const reset = save.reset;

  useEffect(() => {
    if (!open) return;
    reset();
    if (!record) {
      setV({ ...EMPTY, batchId: batchId ?? '' });
      return;
    }
    const { program } = record.batch;
    setV({
      academicYearId: record.semester?.academicYear.id ?? '',
      semesterId: record.semesterId ?? '',
      facultyId: program.department.facultyId,
      departmentId: program.departmentId,
      programId: program.id,
      batchId: record.batchId,
      name: record.name,
      code: record.code ?? '',
      shiftId: record.shiftId ?? '',
      capacity: record.capacity?.toString() ?? '',
      coordinatorId: record.coordinatorId ?? '',
      active: record.active,
    });
  }, [open, record, batchId, reset]);

  const fixedBatch = Boolean(record || batchId);
  const departmentRows = departments.data?.filter((d) => !v.facultyId || d.facultyId === v.facultyId);
  const programRows = programs.data?.filter((p) =>
    v.departmentId ? p.departmentId === v.departmentId : departmentRows?.some((d) => d.id === p.departmentId),
  );
  const batchRows = batches.data?.filter(
    (b) => b.status !== 'CLOSED' && (!v.programId || b.programId === v.programId) && programRows?.some((p) => p.id === b.programId),
  );
  const semesterRows = semesters.data?.filter(
    (s) => isOpenSemester(s.status) && (!v.academicYearId || s.academicYearId === v.academicYearId),
  );
  const batch = batches.data?.find((b) => b.id === v.batchId);

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{record ? 'Edit class' : 'New class'}</DialogTitle>
          <DialogDescription>A class is a teaching group of one batch in one academic semester.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!save.isPending) save.mutate();
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Pick
              id="academicYearId"
              label="Academic year"
              empty="All"
              value={v.academicYearId}
              items={options(years.data)}
              onChange={(academicYearId) => set({ academicYearId, semesterId: '' })}
            />
            <Pick
              id="semesterId"
              label="Academic semester"
              required
              value={v.semesterId}
              items={options(semesterRows)}
              onChange={(semesterId) => set({ semesterId })}
            />
            {fixedBatch ? (
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Batch</Label>
                <p className="text-sm text-muted-foreground">
                  {batch ? `${batch.code} — ${batch.name} (${batch.program?.name})` : 'Loading…'}
                </p>
              </div>
            ) : (
              <>
                <Pick
                  id="facultyId"
                  label="Faculty"
                  empty="All"
                  value={v.facultyId}
                  items={options(faculties.data)}
                  onChange={(facultyId) => set({ facultyId, departmentId: '', programId: '', batchId: '' })}
                />
                <Pick
                  id="departmentId"
                  label="Department"
                  empty="All"
                  value={v.departmentId}
                  items={options(departmentRows)}
                  onChange={(departmentId) => set({ departmentId, programId: '', batchId: '' })}
                />
                <Pick
                  id="programId"
                  label="Program"
                  empty="All"
                  value={v.programId}
                  items={options(programRows)}
                  onChange={(programId) => set({ programId, batchId: '' })}
                />
                <Pick
                  id="batchId"
                  label="Batch"
                  required
                  value={v.batchId}
                  items={options(batchRows, (b) => `${b.code} — ${b.name}`)}
                  onChange={(id) => set({ batchId: id })}
                />
              </>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="name">
                Class name<span className="text-destructive"> *</span>
              </Label>
              <Input id="name" list="class-names" required value={v.name} onChange={(e) => set({ name: e.target.value })} />
              <datalist id="class-names">
                {['Class A', 'Class B', 'Class C'].map((n) => (
                  <option key={n} value={n} />
                ))}
              </datalist>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="code">
                Class code<span className="text-destructive"> *</span>
              </Label>
              <Input id="code" required value={v.code} onChange={(e) => set({ code: e.target.value })} />
            </div>
            <Pick
              id="shiftId"
              label="Shift"
              empty="None"
              value={v.shiftId}
              items={options(shifts.data?.filter((s) => s.active || s.id === v.shiftId))}
              onChange={(shiftId) => set({ shiftId })}
            />
            <div className="space-y-1.5">
              <Label htmlFor="capacity">
                Maximum students<span className="text-destructive"> *</span>
              </Label>
              <Input
                id="capacity"
                type="number"
                min={1}
                required
                value={v.capacity}
                onChange={(e) => set({ capacity: e.target.value })}
              />
            </div>
            <Pick
              id="coordinatorId"
              label="Class coordinator"
              empty="None"
              value={v.coordinatorId}
              items={(lecturers.data ?? []).map((l) => ({ id: l.id, label: `${l.firstName} ${l.lastName}` }))}
              onChange={(coordinatorId) => set({ coordinatorId })}
            />
            <Pick
              id="active"
              label="Status"
              required
              value={String(v.active)}
              items={[
                { id: 'true', label: 'Active' },
                { id: 'false', label: 'Inactive' },
              ]}
              onChange={(active) => set({ active: active !== 'false' })}
            />
          </div>
          {save.isError && (
            <p className="text-sm text-destructive" role="alert">
              {(save.error as Error).message}
            </p>
          )}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? 'Saving…' : 'Save'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
