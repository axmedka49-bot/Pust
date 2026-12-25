'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { listAll, type Row } from '@/lib/academics';
import { Label } from '@/components/ui/label';

export interface ClassRow {
  id: string;
  batchId: string;
  semesterId: string | null;
  name: string;
  code: string | null;
  shiftId: string | null;
  coordinatorId: string | null;
  capacity: number | null;
  active: boolean;
  enrolled: number;
  remaining: number | null;
  /** The semester has finished, so nothing about the class can change. */
  locked: boolean;
  semester: { id: string; name: string; status: string; academicYear: { id: string; name: string } } | null;
  shift: { id: string; name: string } | null;
  coordinator: { id: string; firstName: string; lastName: string } | null;
  batch: {
    id: string;
    code: string;
    name: string;
    programId: string;
    status: string;
    program: {
      id: string;
      name: string;
      departmentId: string;
      department: { id: string; name: string; facultyId: string; faculty: { id: string; name: string } };
    };
  };
}

export const selectCls = 'h-9 w-full rounded-md border border-input bg-background px-3 text-sm';

export const isOpenSemester = (status?: string) => status !== 'COMPLETED' && status !== 'CLOSED';

export const useRows = (path: string) => useQuery({ queryKey: ['academics-refs', path, 'rows'], queryFn: () => listAll(path) });

export const useLecturers = () =>
  useQuery({
    queryKey: ['timetable-lecturers'],
    queryFn: () =>
      api<{ data: { id: string; firstName: string; lastName: string }[] }>('/api/v1/timetable/lecturers').then(
        (r) => r.data,
      ),
  });

export const options = (rows: Row[] | undefined, label: (r: Row) => string = (r) => r.name) =>
  (rows ?? []).map((r) => ({ id: r.id as string, label: label(r) }));

export function Pick({
  id,
  label,
  value,
  onChange,
  items,
  empty = 'Select…',
  required,
  disabled,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  items: { id: string; label: string }[];
  empty?: string;
  required?: boolean;
  disabled?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>
        {label}
        {required && <span className="text-destructive"> *</span>}
      </Label>
      <select
        id={id}
        className={selectCls}
        value={value}
        required={required}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">{empty}</option>
        {items.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}
