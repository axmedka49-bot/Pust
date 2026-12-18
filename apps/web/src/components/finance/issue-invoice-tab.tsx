'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { createInvoice, listAwards, listDiscounts, type FeeType } from '@/lib/finance-api';
import { listStudents } from '@/lib/students-api';
import { assetList } from '@/lib/academics';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { InstallmentFields, SINGLE_PAYMENT, type InstallmentChoice } from './installment-fields';
import { CardShell, TitleCase, fmt, selectCls } from './shared';

const FEE_TYPES: FeeType[] = ['TUITION', 'REGISTRATION', 'ACCOMMODATION', 'LIBRARY', 'LAB', 'SPORTS', 'MEDICAL', 'OTHER'];

/** One invoice for one student. A discount or scholarship is taken off the amount. */
export function IssueInvoiceTab({ onDone }: { onDone?: () => void }) {
  const qc = useQueryClient();
  const [studentId, setStudentId] = useState('');
  const [item, setItem] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [type, setType] = useState<FeeType>('TUITION');
  const [semesterId, setSemesterId] = useState('');
  const [discountId, setDiscountId] = useState('');
  const [awardId, setAwardId] = useState('');
  const [plan, setPlan] = useState<InstallmentChoice>(SINGLE_PAYMENT);

  const students = useQuery({
    queryKey: ['finance-invoice-students'],
    queryFn: () => listStudents({ limit: 1000 }).then((r) => r.data),
  });
  const semesters = useQuery({ queryKey: ['finance-semesters'], queryFn: () => assetList('semesters') });
  const discounts = useQuery({ queryKey: ['finance-active-discounts'], queryFn: () => listDiscounts({ active: 'true' }) });
  const awards = useQuery({
    queryKey: ['finance-awards-for-invoice', studentId],
    queryFn: () => listAwards({ studentProfileId: studentId }),
    enabled: Boolean(studentId),
  });

  const create = useMutation({
    mutationFn: () =>
      createInvoice({
        studentProfileId: studentId,
        item,
        description: description || undefined,
        amount: Number(amount),
        feeType: type,
        dueDate: dueDate || undefined,
        semesterId: semesterId || undefined,
        discountId: discountId || undefined,
        scholarshipId: awardId || undefined,
        installments: plan.installments > 1 ? plan.installments : undefined,
        intervalMonths: plan.installments > 1 ? plan.intervalMonths : undefined,
      }),
    onSuccess: () => {
      toast.success('Invoice issued');
      setStudentId('');
      setItem('');
      setDescription('');
      setAmount('');
      setDueDate('');
      setDiscountId('');
      setAwardId('');
      setPlan(SINGLE_PAYMENT);
      qc.invalidateQueries({ queryKey: ['finance-invoices'] });
      qc.invalidateQueries({ queryKey: ['finance-summary'] });
      onDone?.();
    },
  });

  return (
    <div className="space-y-6">
      <CardShell
        title="Issue an invoice"
        description="One invoice for one student (a lab fee, a fine, arrears). A discount or scholarship is taken off the amount automatically."
        icon={<Plus className="h-5 w-5" />}
      >
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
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
            <Input placeholder="IT Lab Fee" value={item} onChange={(e) => setItem(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Type</Label>
            <select value={type} onChange={(e) => setType(e.target.value as FeeType)} className={selectCls}>
              {FEE_TYPES.map((t) => (
                <option key={t} value={t}>{TitleCase(t)}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label>Amount</Label>
            <Input type="number" min="0" placeholder="300" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>{plan.installments > 1 ? 'First due date' : 'Due date'}</Label>
            <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </div>
          <InstallmentFields value={plan} onChange={setPlan} />
          <div className="space-y-1.5">
            <Label>Semester</Label>
            <select value={semesterId} onChange={(e) => setSemesterId(e.target.value)} className={selectCls}>
              <option value="">None</option>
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
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Input placeholder="Description (optional)" value={description} onChange={(e) => setDescription(e.target.value)} className="max-w-md" />
          <Button size="sm" onClick={() => create.mutate()} disabled={create.isPending || !studentId || !item || !amount}>
            {create.isPending ? 'Issuing…' : 'Issue invoice'}
          </Button>
          {create.isError ? <span className="text-sm text-destructive">{(create.error as Error).message}</span> : null}
        </div>
      </CardShell>
    </div>
  );
}
