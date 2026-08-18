'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { GraduationCap, Plus, Users } from 'lucide-react';
import { toast } from 'sonner';
import { bulkBillSemester, createTuition, listAwards, listDiscounts, listTuitions, type Tuition } from '@/lib/finance-api';
import { listStudents } from '@/lib/students-api';
import { assetList } from '@/lib/academics';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { StatusBadge, CardShell, TableShell, fmt, selectCls } from './shared';
import { TableRow, TableCell } from '@/components/ui/table';

export function TuitionTab() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');

  const [studentId, setStudentId] = useState('');
  const [item, setItem] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [semesterId, setSemesterId] = useState('');
  const [discountId, setDiscountId] = useState('');
  const [awardId, setAwardId] = useState('');

  const [bulkSemesterId, setBulkSemesterId] = useState('');
  const [bulkProgramId, setBulkProgramId] = useState('');
  const [bulkDueDate, setBulkDueDate] = useState('');

  const list = useQuery({
    queryKey: ['finance-tuitions', search, status],
    queryFn: () => listTuitions({ search: search || undefined, status: status || undefined, limit: 100 }),
  });
  const students = useQuery({
    queryKey: ['finance-tuition-students'],
    queryFn: () => listStudents({ limit: 1000 }).then((r) => r.data),
  });
  const semesters = useQuery({ queryKey: ['finance-semesters'], queryFn: () => assetList('semesters') });
  const programs = useQuery({ queryKey: ['finance-programs'], queryFn: () => assetList('programs') });
  const discounts = useQuery({ queryKey: ['finance-tuition-discounts'], queryFn: () => listDiscounts({ active: 'true' }) });
  const awards = useQuery({
    queryKey: ['finance-awards-for-tuition', studentId],
    queryFn: () => listAwards(studentId ? { studentProfileId: studentId } : {}),
    enabled: Boolean(studentId),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['finance-tuitions'] });
    qc.invalidateQueries({ queryKey: ['finance-summary'] });
  };

  const create = useMutation({
    mutationFn: () =>
      createTuition({
        studentProfileId: studentId,
        item,
        amount: Number(amount),
        dueDate: dueDate || undefined,
        semesterId: semesterId || undefined,
        discountId: discountId || undefined,
        scholarshipId: awardId || undefined,
      }),
    onSuccess: () => {
      setStudentId('');
      setItem('');
      setAmount('');
      setDueDate('');
      setDiscountId('');
      setAwardId('');
      invalidate();
    },
  });

  const bulkBill = useMutation({
    mutationFn: () =>
      bulkBillSemester({
        semesterId: bulkSemesterId,
        programId: bulkProgramId || undefined,
        dueDate: bulkDueDate || undefined,
      }),
    onSuccess: (result) => {
      toast.success(`Billed ${result.billed} students, skipped ${result.skipped}`);
      setBulkDueDate('');
      invalidate();
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Failed to bulk bill semester');
    },
  });

  return (
    <div className="space-y-6">
      <CardShell
        title="Bulk bill semester"
        description="Charge tuition fees to every eligible student for a semester at once, optionally filtered by program."
        icon={<Users className="h-5 w-5" />}
      >
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="space-y-1.5">
            <Label>Semester</Label>
            <select value={bulkSemesterId} onChange={(e) => setBulkSemesterId(e.target.value)} className={selectCls}>
              <option value="">Select semester…</option>
              {(semesters.data ?? []).map((s) => (
                <option key={s.id} value={s.id}>{s.label}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label>Program (optional)</Label>
            <select value={bulkProgramId} onChange={(e) => setBulkProgramId(e.target.value)} className={selectCls}>
              <option value="">All programs</option>
              {(programs.data ?? []).map((p) => (
                <option key={p.id} value={p.id}>{p.label}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label>Due date (optional)</Label>
            <Input type="date" value={bulkDueDate} onChange={(e) => setBulkDueDate(e.target.value)} />
          </div>
          <div className="flex items-end">
            <Button size="sm" onClick={() => bulkBill.mutate()} disabled={bulkBill.isPending || !bulkSemesterId}>
              {bulkBill.isPending ? 'Billing…' : 'Bulk Bill'}
            </Button>
          </div>
        </div>
        {bulkBill.isError ? <p className="mt-2 text-sm text-destructive">{(bulkBill.error as Error).message}</p> : null}
      </CardShell>

      <CardShell
        title="Bill tuition"
        description="Create a semester charge. Discounts and scholarships are applied automatically."
        icon={<Plus className="h-5 w-5" />}
      >
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="space-y-1.5">
            <Label>Student</Label>
            <select value={studentId} onChange={(e) => { setStudentId(e.target.value); setAwardId(''); }} className={selectCls}>
              <option value="">Select student…</option>
              {(students.data ?? []).map((s) => (
                <option key={s.id} value={s.id}>{s.user.firstName} {s.user.lastName} ({s.studentId})</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label>Item</Label>
            <Input placeholder="Semester Tuition" value={item} onChange={(e) => setItem(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Amount</Label>
            <Input type="number" min="0" placeholder="45000" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Semester</Label>
            <select value={semesterId} onChange={(e) => setSemesterId(e.target.value)} className={selectCls}>
              <option value="">Current semester</option>
              {(semesters.data ?? []).map((s) => (
                <option key={s.id} value={s.id}>{s.label}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label>Discount</Label>
            <select value={discountId} onChange={(e) => setDiscountId(e.target.value)} className={selectCls}>
              <option value="">None</option>
              {(discounts.data ?? []).map((d) => (
                <option key={d.id} value={d.id}>{d.name} ({d.type === 'PERCENTAGE' ? `${d.value}%` : fmt(d.value)})</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label>Scholarship</Label>
            <select value={awardId} onChange={(e) => setAwardId(e.target.value)} className={selectCls} disabled={!studentId}>
              <option value="">{studentId ? 'None' : 'Select a student first'}</option>
              {(awards.data ?? []).filter((a) => a.status === 'ACTIVE').map((a) => (
                <option key={a.id} value={a.id}>{a.scholarship.name} ({fmt(a.amount)})</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label>Due date</Label>
            <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </div>
          <div className="flex items-end">
            <Button size="sm" onClick={() => create.mutate()} disabled={create.isPending || !studentId || !item || !amount}>
              {create.isPending ? 'Billing…' : 'Create charge'}
            </Button>
          </div>
        </div>
        {create.isError ? <p className="mt-2 text-sm text-destructive">{(create.error as Error).message}</p> : null}
      </CardShell>

      <CardShell
        title="Tuition charges"
        icon={<GraduationCap className="h-5 w-5" />}
        action={
          <div className="flex gap-2">
            <Input placeholder="Search student…" value={search} onChange={(e) => setSearch(e.target.value)} className="w-44" />
            <select value={status} onChange={(e) => setStatus(e.target.value)} className={selectCls}>
              <option value="">All statuses</option>
              <option value="PENDING">Pending</option>
              <option value="PARTIALLY_PAID">Partially paid</option>
              <option value="PAID">Paid</option>
              <option value="OVERDUE">Overdue</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </div>
        }
      >
        <div className="overflow-x-auto">
          <TableShell
            loading={list.isLoading}
            error={list.error as Error}
            headers={['Student', 'Item', 'Amount', 'Discount', 'Scholarship', 'Net', 'Paid', 'Status', 'Due']}
          >
            {(list.data?.data ?? []).map((t: Tuition) => (
              <TableRow key={t.id}>
                <TableCell>
                  <div className="text-sm font-medium">{t.studentProfile.user.firstName} {t.studentProfile.user.lastName}</div>
                  <div className="text-xs text-muted-foreground font-mono">{t.studentProfile.studentId}</div>
                </TableCell>
                <TableCell>
                  <div className="text-sm">{t.item}</div>
                  {t.semester && <div className="text-xs text-muted-foreground">{t.semester.name}</div>}
                </TableCell>
                <TableCell className="text-sm">{fmt(t.amount)}</TableCell>
                <TableCell className="text-sm text-emerald-600">-{fmt(t.discountAmount)}</TableCell>
                <TableCell className="text-sm text-emerald-600">-{fmt(t.scholarshipAmount)}</TableCell>
                <TableCell className="text-sm font-semibold">{fmt(t.netAmount)}</TableCell>
                <TableCell className="text-sm">{fmt(t.paidAmount)}</TableCell>
                <TableCell><StatusBadge status={t.status} /></TableCell>
                <TableCell className="text-sm">{t.dueDate ? new Date(t.dueDate).toLocaleDateString() : '—'}</TableCell>
              </TableRow>
            ))}
          </TableShell>
        </div>
      </CardShell>
    </div>
  );
}