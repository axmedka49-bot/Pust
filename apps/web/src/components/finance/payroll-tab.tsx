'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, Banknote, ChevronDown, ChevronRight, Play, Users } from 'lucide-react';
import {
  cancelPayrollRun,
  createEmployee,
  createPayrollRun,
  listEmployees,
  listPayrollRuns,
  payPayrollRun,
  processPayrollRun,
  updatePayrollItem,
  type Employee,
  type PayrollItemRow,
  type PayrollRun,
} from '@/lib/finance-api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { StatusBadge, CardShell, TableShell, TitleCase, fmt } from './shared';
import { TableRow, TableCell } from '@/components/ui/table';

export function PayrollTab() {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: ['finance-payroll'] });

  const employees = useQuery({ queryKey: ['finance-employees'], queryFn: () => listEmployees() });
  const runs = useQuery({ queryKey: ['finance-payroll'], queryFn: () => listPayrollRuns() });

  const [empId, setEmpId] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [designation, setDesignation] = useState('');
  const [department, setDepartment] = useState('');
  const [baseSalary, setBaseSalary] = useState('');
  const [bankName, setBankName] = useState('');
  const [bankAccount, setBankAccount] = useState('');

  const [runTitle, setRunTitle] = useState('');
  const [runPeriod, setRunPeriod] = useState('');
  const [openRun, setOpenRun] = useState<string | null>(null);

  const addEmployee = useMutation({
    mutationFn: () =>
      createEmployee({
        employeeId: empId,
        firstName,
        lastName,
        designation: designation || undefined,
        department: department || undefined,
        baseSalary: baseSalary ? Number(baseSalary) : undefined,
        bankName: bankName || undefined,
        bankAccount: bankAccount || undefined,
      }),
    onSuccess: () => {
      setEmpId('');
      setFirstName('');
      setLastName('');
      setDesignation('');
      setDepartment('');
      setBaseSalary('');
      setBankName('');
      setBankAccount('');
      qc.invalidateQueries({ queryKey: ['finance-employees'] });
    },
  });

  const createRun = useMutation({
    mutationFn: () => createPayrollRun({ title: runTitle, period: runPeriod }),
    onSuccess: () => {
      setRunTitle('');
      setRunPeriod('');
      invalidate();
    },
  });

  const process = useMutation({ mutationFn: processPayrollRun, onSuccess: invalidate });
  const pay = useMutation({ mutationFn: payPayrollRun, onSuccess: invalidate });
  const cancelRun = useMutation({ mutationFn: cancelPayrollRun, onSuccess: invalidate });

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <CardShell title="Add employee" description="Employees appear as payroll items when a run is created." icon={<Users className="h-5 w-5" />}>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Employee ID</Label>
                <Input placeholder="EMP-004" value={empId} onChange={(e) => setEmpId(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Designation</Label>
                <Input placeholder="Lecturer" value={designation} onChange={(e) => setDesignation(e.target.value)} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>First name</Label>
                <Input value={firstName} onChange={(e) => setFirstName(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Last name</Label>
                <Input value={lastName} onChange={(e) => setLastName(e.target.value)} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Department</Label>
                <Input placeholder="Registry" value={department} onChange={(e) => setDepartment(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Base salary (per period)</Label>
                <Input type="number" min="0" placeholder="50000" value={baseSalary} onChange={(e) => setBaseSalary(e.target.value)} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Bank</Label>
                <Input placeholder="Bank name" value={bankName} onChange={(e) => setBankName(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Account</Label>
                <Input placeholder="Account number" value={bankAccount} onChange={(e) => setBankAccount(e.target.value)} />
              </div>
            </div>
            <Button size="sm" onClick={() => addEmployee.mutate()} disabled={addEmployee.isPending || !empId || !firstName || !lastName}>
              {addEmployee.isPending ? 'Saving…' : 'Add employee'}
            </Button>
            {addEmployee.isError ? <p className="text-sm text-destructive">{(addEmployee.error as Error).message}</p> : null}
          </div>
        </CardShell>

        <CardShell title="Create payroll run" description="Generates pay items for every active employee, seeded from base salary." icon={<Banknote className="h-5 w-5" />}>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Title</Label>
              <Input placeholder="August 2026 Payroll" value={runTitle} onChange={(e) => setRunTitle(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Period</Label>
              <Input placeholder="2026-08" value={runPeriod} onChange={(e) => setRunPeriod(e.target.value)} />
            </div>
            <Button size="sm" onClick={() => createRun.mutate()} disabled={createRun.isPending || !runTitle || !runPeriod}>
              {createRun.isPending ? 'Creating…' : 'Create run'}
            </Button>
            {createRun.isError ? <p className="text-sm text-destructive">{(createRun.error as Error).message}</p> : null}
          </div>
        </CardShell>
      </div>

      <CardShell title="Employees" icon={<Users className="h-5 w-5" />}>
        <div className="overflow-x-auto">
          <TableShell loading={employees.isLoading} error={employees.error as Error} headers={['ID', 'Name', 'Designation', 'Department', 'Base salary', 'Bank']}>
            {(employees.data ?? []).map((e: Employee) => (
              <TableRow key={e.id}>
                <TableCell className="font-mono text-sm">{e.employeeId}</TableCell>
                <TableCell>
                  <div className="text-sm font-medium">{e.firstName} {e.lastName}</div>
                  {e.email && <div className="text-xs text-muted-foreground">{e.email}</div>}
                </TableCell>
                <TableCell className="text-sm">{e.designation ?? '—'}</TableCell>
                <TableCell className="text-sm">{e.department ?? '—'}</TableCell>
                <TableCell className="text-sm font-medium">{fmt(e.baseSalary)}</TableCell>
                <TableCell className="text-sm">{e.bankName ? `${e.bankName} · ${e.bankAccount ?? ''}` : '—'}</TableCell>
              </TableRow>
            ))}
          </TableShell>
        </div>
      </CardShell>

      <CardShell title="Payroll runs" icon={<Banknote className="h-5 w-5" />}>
        <div className="overflow-x-auto">
          <TableShell loading={runs.isLoading} error={runs.error as Error} headers={['', 'Title', 'Period', 'Items', 'Gross', 'Deductions', 'Net', 'Status', 'Actions']}>
            {(runs.data ?? []).map((run: PayrollRun) => (
              <RunRow
                key={run.id}
                run={run}
                open={openRun === run.id}
                onToggle={() => setOpenRun(openRun === run.id ? null : run.id)}
                process={process}
                pay={pay}
                cancel={cancelRun}
                onChanged={invalidate}
              />
            ))}
          </TableShell>
        </div>
      </CardShell>
    </div>
  );
}

function RunRow(props: {
  run: PayrollRun;
  open: boolean;
  onToggle: () => void;
  process: { mutate: (id: string) => void; isPending: boolean };
  pay: { mutate: (id: string) => void; isPending: boolean };
  cancel: { mutate: (id: string) => void; isPending: boolean };
  onChanged: () => void;
}) {
  const { run, open, onToggle, process, pay, cancel, onChanged } = props;
  const qc = useQueryClient();
  const edit = useMutation({
    mutationFn: ({ itemId, data }: { itemId: string; data: Record<string, number> }) =>
      updatePayrollItem(run.id, itemId, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['finance-payroll'] });
      onChanged();
    },
  });

  return (
    <>
      <TableRow key={run.id}>
        <TableCell>
          <button onClick={onToggle} className="text-muted-foreground hover:text-foreground">
            {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
          </button>
        </TableCell>
        <TableCell>
          <div className="text-sm font-medium">{run.title}</div>
          <div className="text-xs text-muted-foreground">{new Date(run.createdAt).toLocaleDateString()}</div>
        </TableCell>
        <TableCell className="font-mono text-sm">{run.period}</TableCell>
        <TableCell className="text-sm">{run._count?.items ?? 0}</TableCell>
        <TableCell className="text-sm">{fmt(run.totalGross)}</TableCell>
        <TableCell className="text-sm">-{fmt(run.totalDeductions)}</TableCell>
        <TableCell className="text-sm font-semibold">{fmt(run.totalNet)}</TableCell>
        <TableCell><StatusBadge status={run.status} /></TableCell>
        <TableCell>
          <div className="flex items-center gap-1">
            {run.status === 'DRAFT' && (
              <Button variant="outline" size="sm" onClick={() => process.mutate(run.id)} disabled={process.isPending}>
                <Play className="h-4 w-4" /> Process
              </Button>
            )}
            {run.status === 'PROCESSED' && (
              <Button variant="outline" size="sm" onClick={() => pay.mutate(run.id)} disabled={pay.isPending}>
                Mark paid
              </Button>
            )}
            {run.status !== 'PAID' && run.status !== 'CANCELLED' && (
              <Button variant="ghost" size="sm" onClick={() => cancel.mutate(run.id)}>
                <Ban className="h-4 w-4 text-destructive" />
              </Button>
            )}
          </div>
        </TableCell>
      </TableRow>
      {open ? (
        <TableRow>
          <TableCell colSpan={9} className="bg-muted/40">
            {run.items && run.items.length > 0 ? (
              <div className="space-y-2">
                {run.items.map((item: PayrollItemRow) => (
                  <PayrollItemEditor key={item.id} item={item} runStatus={run.status} edit={edit} />
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No items. Fetch the run to load pay items.</p>
            )}
          </TableCell>
        </TableRow>
      ) : null}
    </>
  );
}

function PayrollItemEditor(props: {
  item: PayrollItemRow;
  runStatus: PayrollRun['status'];
  edit: { mutate: (a: { itemId: string; data: Record<string, number> }) => void; isPending: boolean };
}) {
  const { item, runStatus, edit } = props;
  const [basic, setBasic] = useState(String(item.basicPay));
  const [allowances, setAllowances] = useState(String(item.allowances));
  const [deductions, setDeductions] = useState(String(item.deductions));

  const editable = runStatus === 'DRAFT' || runStatus === 'PROCESSED';

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-md border bg-background px-3 py-2">
      <div className="w-44">
        <div className="text-sm font-medium">{item.employee.firstName} {item.employee.lastName}</div>
        <div className="text-xs text-muted-foreground">{item.employee.employeeId}</div>
      </div>
      <div className="space-y-1">
        <Label className="text-xs">Basic</Label>
        <Input type="number" min="0" className="h-8 w-28" value={basic} disabled={!editable} onChange={(e) => setBasic(e.target.value)} />
      </div>
      <div className="space-y-1">
        <Label className="text-xs">Allowances</Label>
        <Input type="number" min="0" className="h-8 w-28" value={allowances} disabled={!editable} onChange={(e) => setAllowances(e.target.value)} />
      </div>
      <div className="space-y-1">
        <Label className="text-xs">Deductions</Label>
        <Input type="number" min="0" className="h-8 w-28" value={deductions} disabled={!editable} onChange={(e) => setDeductions(e.target.value)} />
      </div>
      <div className="ml-auto text-right">
        <div className="text-sm font-semibold">{fmt(Number(basic || 0) + Number(allowances || 0) - Number(deductions || 0))}</div>
        <div className="text-xs text-muted-foreground">{TitleCase(item.status)}</div>
      </div>
      {editable ? (
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            edit.mutate({
              itemId: item.id,
              data: { basicPay: Number(basic), allowances: Number(allowances), deductions: Number(deductions) },
            })
          }
          disabled={edit.isPending}
        >
          {edit.isPending ? '…' : 'Save'}
        </Button>
      ) : null}
    </div>
  );
}