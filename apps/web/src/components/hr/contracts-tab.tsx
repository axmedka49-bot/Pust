'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, FileSignature, XCircle } from 'lucide-react';
import {
  activateContract,
  createContract,
  listContracts,
  listEmployees,
  terminateContract,
  updateContract,
  type Contract,
  type EmploymentType,
} from '@/lib/hr-api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { StatusBadge, CardShell, TableShell, TitleCase, fmt, selectCls } from './shared';
import { TableRow, TableCell } from '@/components/ui/table';

const TYPES: EmploymentType[] = ['FULL_TIME', 'PART_TIME', 'FIXED_TERM', 'INTERNSHIP', 'CONSULTANCY'];

export function ContractsTab() {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: ['hr-contracts'] });

  const contracts = useQuery({ queryKey: ['hr-contracts'], queryFn: () => listContracts() });
  const employees = useQuery({ queryKey: ['hr-employees'], queryFn: () => listEmployees({ active: 'true' }) });

  const [contractNo, setContractNo] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [type, setType] = useState<EmploymentType>('FULL_TIME');
  const [title, setTitle] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [salary, setSalary] = useState('');
  const [probationDays, setProbationDays] = useState('90');

  const add = useMutation({
    mutationFn: () =>
      createContract({
        contractNo,
        employeeId,
        type,
        title: title || undefined,
        startDate,
        endDate: endDate || undefined,
        salary: salary ? Number(salary) : undefined,
        probationDays: probationDays ? Number(probationDays) : undefined,
      }),
    onSuccess: () => {
      setContractNo('');
      setEmployeeId('');
      setType('FULL_TIME');
      setTitle('');
      setStartDate('');
      setEndDate('');
      setSalary('');
      setProbationDays('90');
      invalidate();
    },
  });

  const activate = useMutation({ mutationFn: activateContract, onSuccess: invalidate });
  const terminate = useMutation({ mutationFn: terminateContract, onSuccess: invalidate });
  const sign = useMutation({
    mutationFn: ({ id, side }: { id: string; side: 'signedByEmployee' | 'signedByEmployer' }) =>
      updateContract(id, { [side]: true }),
    onSuccess: invalidate,
  });

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <CardShell title="New contract" description="Contracts are created as drafts until activated." icon={<FileSignature className="h-5 w-5" />}>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Contract no.</Label>
                <Input placeholder="CTR-2026-005" value={contractNo} onChange={(e) => setContractNo(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Employee</Label>
                <select className={selectCls} value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
                  <option value="">Select employee…</option>
                  {(employees.data ?? []).map((e) => (
                    <option key={e.id} value={e.id}>{e.firstName} {e.lastName} ({e.employeeId})</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Type</Label>
                <select className={selectCls} value={type} onChange={(e) => setType(e.target.value as EmploymentType)}>
                  {TYPES.map((t) => <option key={t} value={t}>{TitleCase(t)}</option>)}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Title / role</Label>
                <Input placeholder="Lecturer" value={title} onChange={(e) => setTitle(e.target.value)} />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>Start</Label>
                <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>End (optional)</Label>
                <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Salary</Label>
                <Input type="number" min="0" placeholder="50000" value={salary} onChange={(e) => setSalary(e.target.value)} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Probation (days)</Label>
              <Input type="number" min="0" value={probationDays} onChange={(e) => setProbationDays(e.target.value)} />
            </div>
            <Button size="sm" onClick={() => add.mutate()} disabled={add.isPending || !contractNo || !employeeId || !startDate}>
              {add.isPending ? 'Saving…' : 'Create contract'}
            </Button>
            {add.isError ? <p className="text-sm text-destructive">{(add.error as Error).message}</p> : null}
          </div>
        </CardShell>

        <CardShell title="Contract actions" description="Activate, terminate or record signatures on existing contracts." icon={<CheckCircle2 className="h-5 w-5" />}>
          <div className="space-y-2">
            {(contracts.data ?? []).slice(0, 6).map((c: Contract) => (
              <div key={c.id} className="flex flex-wrap items-center gap-2 rounded-md border bg-background px-3 py-2">
                <div className="flex-1">
                  <div className="text-sm font-medium">{c.contractNo}</div>
                  <div className="text-xs text-muted-foreground">
                    {c.employee.firstName} {c.employee.lastName} · {c.title ?? TitleCase(c.type)}
                  </div>
                </div>
                <StatusBadge status={c.status} />
                {c.status === 'DRAFT' && (
                  <Button variant="outline" size="sm" onClick={() => activate.mutate(c.id)} disabled={activate.isPending}>
                    Activate
                  </Button>
                )}
                {c.status === 'ACTIVE' && (
                  <Button variant="ghost" size="sm" onClick={() => terminate.mutate(c.id)} disabled={terminate.isPending}>
                    <XCircle className="h-4 w-4 text-destructive" /> Terminate
                  </Button>
                )}
              </div>
            ))}
            {(contracts.data ?? []).length === 0 && <p className="text-sm text-muted-foreground">No contracts yet.</p>}
          </div>
        </CardShell>
      </div>

      <CardShell title="All contracts" icon={<FileSignature className="h-5 w-5" />}>
        <div className="overflow-x-auto">
          <TableShell loading={contracts.isLoading} error={contracts.error as Error} headers={['No.', 'Employee', 'Role', 'Type', 'Period', 'Salary', 'Status', 'Signatures', 'Actions']}>
            {(contracts.data ?? []).map((c: Contract) => (
              <TableRow key={c.id}>
                <TableCell className="font-mono text-sm">{c.contractNo}</TableCell>
                <TableCell className="text-sm">{c.employee.firstName} {c.employee.lastName}</TableCell>
                <TableCell className="text-sm">{c.title ?? '—'}</TableCell>
                <TableCell className="text-sm">{TitleCase(c.type)}</TableCell>
                <TableCell className="text-sm">
                  {new Date(c.startDate).toLocaleDateString()}
                  {c.endDate ? ` → ${new Date(c.endDate).toLocaleDateString()}` : ''}
                </TableCell>
                <TableCell className="text-sm font-medium">{fmt(c.salary)}</TableCell>
                <TableCell><StatusBadge status={c.status} /></TableCell>
                <TableCell className="text-sm">
                  <div className="space-y-1">
                    <SignButton done={c.signedByEmployee} label="Employee" onClick={() => sign.mutate({ id: c.id, side: 'signedByEmployee' })} />
                    <SignButton done={c.signedByEmployer} label="Employer" onClick={() => sign.mutate({ id: c.id, side: 'signedByEmployer' })} />
                  </div>
                </TableCell>
                <TableCell>
                  {c.status === 'DRAFT' && (
                    <Button variant="outline" size="sm" onClick={() => activate.mutate(c.id)} disabled={activate.isPending}>
                      Activate
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableShell>
        </div>
      </CardShell>
    </div>
  );
}

function SignButton({ done, label, onClick }: { done: boolean; label: string; onClick: () => void }) {
  return done ? (
    <span className="flex items-center gap-1 text-xs text-emerald-600">
      <CheckCircle2 className="h-3.5 w-3.5" /> {label} signed
    </span>
  ) : (
    <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={onClick}>
      Sign as {label}
    </Button>
  );
}
