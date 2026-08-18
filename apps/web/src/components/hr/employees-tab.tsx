'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ChevronRight, UserPlus, Users } from 'lucide-react';
import {
  createEmployee,
  listEmployees,
  updateEmployee,
  type EmploymentType,
  type HrEmployee,
} from '@/lib/hr-api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { StatusBadge, CardShell, TableShell, TitleCase, fmt, selectCls } from './shared';
import { TableRow, TableCell } from '@/components/ui/table';

const EMPLOYMENT_TYPES: EmploymentType[] = ['FULL_TIME', 'PART_TIME', 'FIXED_TERM', 'INTERNSHIP', 'CONSULTANCY'];

export function EmployeesTab() {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: ['hr-employees'] });

  const employees = useQuery({ queryKey: ['hr-employees'], queryFn: () => listEmployees() });

  const [empId, setEmpId] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [designation, setDesignation] = useState('');
  const [department, setDepartment] = useState('');
  const [employmentType, setEmploymentType] = useState<EmploymentType>('FULL_TIME');
  const [baseSalary, setBaseSalary] = useState('');
  const [hireDate, setHireDate] = useState('');
  const [open, setOpen] = useState<string | null>(null);

  const add = useMutation({
    mutationFn: () =>
      createEmployee({
        employeeId: empId,
        firstName,
        lastName,
        email: email || undefined,
        designation: designation || undefined,
        department: department || undefined,
        employmentType,
        baseSalary: baseSalary ? Number(baseSalary) : undefined,
        hireDate: hireDate || undefined,
      }),
    onSuccess: () => {
      setEmpId('');
      setFirstName('');
      setLastName('');
      setEmail('');
      setDesignation('');
      setDepartment('');
      setEmploymentType('FULL_TIME');
      setBaseSalary('');
      setHireDate('');
      invalidate();
    },
  });

  const toggle = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) => updateEmployee(id, { active }),
    onSuccess: invalidate,
  });

  return (
    <div className="space-y-6">
      <CardShell title="Add employee" description="New staff appear in payroll runs and can be issued contracts." icon={<UserPlus className="h-5 w-5" />}>
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Employee ID</Label>
              <Input placeholder="EMP-010" value={empId} onChange={(e) => setEmpId(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Email</Label>
              <Input type="email" placeholder="name@university.edu" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>First name</Label>
              <Input value={firstName} onChange={(e) => setFirstName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Last name</Label>
              <Input value={lastName} onChange={(e) => setLastName(e.target.value)} />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Designation</Label>
              <Input placeholder="Lecturer" value={designation} onChange={(e) => setDesignation(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Department</Label>
              <Input placeholder="Registry" value={department} onChange={(e) => setDepartment(e.target.value)} />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Employment type</Label>
              <select className={selectCls} value={employmentType} onChange={(e) => setEmploymentType(e.target.value as EmploymentType)}>
                {EMPLOYMENT_TYPES.map((t) => (
                  <option key={t} value={t}>{TitleCase(t)}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Base salary</Label>
              <Input type="number" min="0" placeholder="50000" value={baseSalary} onChange={(e) => setBaseSalary(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Hire date</Label>
              <Input type="date" value={hireDate} onChange={(e) => setHireDate(e.target.value)} />
            </div>
          </div>
          <Button size="sm" onClick={() => add.mutate()} disabled={add.isPending || !empId || !firstName || !lastName}>
            {add.isPending ? 'Saving…' : 'Add employee'}
          </Button>
          {add.isError ? <p className="text-sm text-destructive">{(add.error as Error).message}</p> : null}
        </div>
      </CardShell>

      <CardShell title="Employees" icon={<Users className="h-5 w-5" />}>
        <div className="overflow-x-auto">
          <TableShell loading={employees.isLoading} error={employees.error as Error} headers={['', 'ID', 'Name', 'Designation', 'Department', 'Type', 'Salary', 'Status', 'Actions']}>
            {(employees.data ?? []).map((e: HrEmployee) => (
              <EmployeeRow
                key={e.id}
                employee={e}
                open={open === e.id}
                onToggle={() => setOpen(open === e.id ? null : e.id)}
                toggle={toggle}
              />
            ))}
          </TableShell>
        </div>
      </CardShell>
    </div>
  );
}

function EmployeeRow(props: {
  employee: HrEmployee;
  open: boolean;
  onToggle: () => void;
  toggle: { mutate: (a: { id: string; active: boolean }) => void; isPending: boolean };
}) {
  const { employee: e, open, onToggle, toggle } = props;
  return (
    <>
      <TableRow>
        <TableCell>
          <button onClick={onToggle} className="text-muted-foreground hover:text-foreground">
            {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
          </button>
        </TableCell>
        <TableCell className="font-mono text-sm">{e.employeeId}</TableCell>
        <TableCell>
          <div className="text-sm font-medium">{e.firstName} {e.lastName}</div>
          {e.email && <div className="text-xs text-muted-foreground">{e.email}</div>}
        </TableCell>
        <TableCell className="text-sm">{e.designation ?? '—'}</TableCell>
        <TableCell className="text-sm">{e.department ?? '—'}</TableCell>
        <TableCell className="text-sm">{TitleCase(e.employmentType)}</TableCell>
        <TableCell className="text-sm font-medium">{fmt(e.baseSalary)}</TableCell>
        <TableCell>
          <StatusBadge status={e.active ? 'ACTIVE' : 'INACTIVE'} />
        </TableCell>
        <TableCell>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => toggle.mutate({ id: e.id, active: !e.active })}
            disabled={toggle.isPending}
          >
            {e.active ? 'Deactivate' : 'Activate'}
          </Button>
        </TableCell>
      </TableRow>
      {open ? (
        <TableRow>
          <TableCell colSpan={9} className="bg-muted/40">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Detail label="Manager" value={e.manager ? `${e.manager.firstName} ${e.manager.lastName}` : '—'} />
              <Detail label="Hire date" value={e.hireDate ? new Date(e.hireDate).toLocaleDateString() : '—'} />
              <Detail label="Gender" value={e.gender ? TitleCase(e.gender) : '—'} />
              <Detail label="Campus" value={e.campus?.name ?? '—'} />
              <Detail label="Contracts" value={String(e._count?.contracts ?? 0)} />
              <Detail label="Leave requests" value={String(e._count?.leaveRequests ?? 0)} />
            </div>
          </TableCell>
        </TableRow>
      ) : null}
    </>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-sm font-medium">{value}</p>
    </div>
  );
}
