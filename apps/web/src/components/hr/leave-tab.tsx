'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Palette, X } from 'lucide-react';
import {
  approveLeave,
  cancelLeave,
  createLeave,
  listEmployees,
  listLeave,
  listLeaveBalances,
  rejectLeave,
  setLeaveBalance,
  type LeaveRequest,
  type LeaveType,
} from '@/lib/hr-api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { StatusBadge, CardShell, TableShell, TitleCase, selectCls } from './shared';
import { TableRow, TableCell } from '@/components/ui/table';

const LEAVE_TYPES: LeaveType[] = ['ANNUAL', 'SICK', 'MATERNITY', 'PATERNITY', 'UNPAID', 'STUDY', 'COMPASSIONATE', 'OTHER'];

export function LeaveTab() {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: ['hr-leave'] });

  const requests = useQuery({ queryKey: ['hr-leave'], queryFn: () => listLeave({ limit: 100 }) });
  const balances = useQuery({ queryKey: ['hr-leave-balances'], queryFn: () => listLeaveBalances() });
  const employees = useQuery({ queryKey: ['hr-employees'], queryFn: () => listEmployees({ active: 'true' }) });

  const [employeeId, setEmployeeId] = useState('');
  const [type, setType] = useState<LeaveType>('ANNUAL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reason, setReason] = useState('');

  const [balEmp, setBalEmp] = useState('');
  const [balYear, setBalYear] = useState(String(new Date().getFullYear()));
  const [balType, setBalType] = useState<LeaveType>('ANNUAL');
  const [entitlement, setEntitlement] = useState('30');

  const add = useMutation({
    mutationFn: () =>
      createLeave({
        employeeId,
        type,
        startDate,
        endDate,
        reason: reason || undefined,
      }),
    onSuccess: () => {
      setEmployeeId('');
      setType('ANNUAL');
      setStartDate('');
      setEndDate('');
      setReason('');
      invalidate();
      qc.invalidateQueries({ queryKey: ['hr-leave-balances'] });
    },
  });

  const approve = useMutation({ mutationFn: approveLeave, onSuccess: invalidate });
  const reject = useMutation({ mutationFn: (id: string) => rejectLeave(id, 'Rejected by HR'), onSuccess: invalidate });
  const cancel = useMutation({ mutationFn: cancelLeave, onSuccess: invalidate });

  const setBal = useMutation({
    mutationFn: () =>
      setLeaveBalance({
        employeeId: balEmp,
        year: Number(balYear),
        type: balType,
        entitlement: Number(entitlement),
      }),
    onSuccess: () => {
      setBalEmp('');
      setBalYear(String(new Date().getFullYear()));
      setBalType('ANNUAL');
      setEntitlement('30');
      qc.invalidateQueries({ queryKey: ['hr-leave-balances'] });
    },
  });

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <CardShell title="Request leave" description="Days are computed automatically from the date range." icon={<Palette className="h-5 w-5" />}>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Employee</Label>
                <select className={selectCls} value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
                  <option value="">Select employee…</option>
                  {(employees.data ?? []).map((e) => (
                    <option key={e.id} value={e.id}>{e.firstName} {e.lastName} ({e.employeeId})</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Type</Label>
                <select className={selectCls} value={type} onChange={(e) => setType(e.target.value as LeaveType)}>
                  {LEAVE_TYPES.map((t) => <option key={t} value={t}>{TitleCase(t)}</option>)}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Start date</Label>
                <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>End date</Label>
                <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Reason</Label>
              <Input value={reason} onChange={(e) => setReason(e.target.value)} />
            </div>
            <Button size="sm" onClick={() => add.mutate()} disabled={add.isPending || !employeeId || !startDate || !endDate}>
              {add.isPending ? 'Saving…' : 'Submit request'}
            </Button>
            {add.isError ? <p className="text-sm text-destructive">{(add.error as Error).message}</p> : null}
          </div>
        </CardShell>

        <CardShell title="Set annual entitlement" description="Defines the leave balance for an employee, year and type." icon={<Palette className="h-5 w-5" />}>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Employee</Label>
              <select className={selectCls} value={balEmp} onChange={(e) => setBalEmp(e.target.value)}>
                <option value="">Select employee…</option>
                {(employees.data ?? []).map((e) => (
                  <option key={e.id} value={e.id}>{e.firstName} {e.lastName} ({e.employeeId})</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>Year</Label>
                <Input type="number" value={balYear} onChange={(e) => setBalYear(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Type</Label>
                <select className={selectCls} value={balType} onChange={(e) => setBalType(e.target.value as LeaveType)}>
                  {LEAVE_TYPES.map((t) => <option key={t} value={t}>{TitleCase(t)}</option>)}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Entitlement</Label>
                <Input type="number" min="0" value={entitlement} onChange={(e) => setEntitlement(e.target.value)} />
              </div>
            </div>
            <Button size="sm" onClick={() => setBal.mutate()} disabled={setBal.isPending || !balEmp || !entitlement}>
              {setBal.isPending ? 'Saving…' : 'Save balance'}
            </Button>
            {setBal.isError ? <p className="text-sm text-destructive">{(setBal.error as Error).message}</p> : null}
          </div>
        </CardShell>
      </div>

      <CardShell title="Leave balances" icon={<Palette className="h-5 w-5" />}>
        <div className="overflow-x-auto">
          <TableShell loading={balances.isLoading} error={balances.error as Error} headers={['Employee', 'Year', 'Type', 'Entitlement', 'Used', 'Remaining']}>
            {(balances.data ?? []).map((b) => (
              <TableRow key={b.id}>
                <TableCell className="text-sm">{b.employee.firstName} {b.employee.lastName}</TableCell>
                <TableCell className="text-sm">{b.year}</TableCell>
                <TableCell className="text-sm">{TitleCase(b.type)}</TableCell>
                <TableCell className="text-sm">{b.entitlement}</TableCell>
                <TableCell className="text-sm">{b.used}</TableCell>
                <TableCell className={`text-sm font-medium ${b.entitlement - b.used < 0 ? 'text-destructive' : ''}`}>
                  {b.entitlement - b.used}
                </TableCell>
              </TableRow>
            ))}
          </TableShell>
        </div>
      </CardShell>

      <CardShell title="Leave requests" icon={<Palette className="h-5 w-5" />}>
        <div className="overflow-x-auto">
          <TableShell loading={requests.isLoading} error={requests.error as Error} headers={['Employee', 'Type', 'Period', 'Days', 'Reason', 'Status', 'Actions']}>
            {((requests.data?.data) ?? []).map((r: LeaveRequest) => (
              <TableRow key={r.id}>
                <TableCell className="text-sm">{r.employee.firstName} {r.employee.lastName}</TableCell>
                <TableCell className="text-sm">{TitleCase(r.type)}</TableCell>
                <TableCell className="text-sm">
                  {new Date(r.startDate).toLocaleDateString()} → {new Date(r.endDate).toLocaleDateString()}
                </TableCell>
                <TableCell className="text-sm">{r.days}</TableCell>
                <TableCell className="text-sm text-muted-foreground">{r.reason ?? '—'}</TableCell>
                <TableCell><StatusBadge status={r.status} /></TableCell>
                <TableCell>
                  <div className="flex items-center gap-1">
                    {r.status === 'PENDING' && (
                      <>
                        <Button variant="outline" size="sm" onClick={() => approve.mutate(r.id)} disabled={approve.isPending}>
                          <Check className="h-4 w-4" /> Approve
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => reject.mutate(r.id)} disabled={reject.isPending}>
                          <X className="h-4 w-4 text-destructive" />
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => cancel.mutate(r.id)} disabled={cancel.isPending}>
                          Cancel
                        </Button>
                      </>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableShell>
        </div>
      </CardShell>
    </div>
  );
}
