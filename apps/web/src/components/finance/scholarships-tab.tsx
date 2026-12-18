'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Award, Plus, UserPlus } from 'lucide-react';
import {
  createAward,
  createScholarship,
  listAwards,
  listScholarships,
  updateScholarship,
  type Scholarship,
  type ScholarshipType,
  type StudentAward,
} from '@/lib/finance-api';
import { listStudents } from '@/lib/students-api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Pager, usePaged } from './pager';
import { StatusBadge, CardShell, TableShell, TitleCase, fmt, selectCls } from './shared';
import { TableRow, TableCell } from '@/components/ui/table';

const SCHOLARSHIP_TYPES: ScholarshipType[] = ['MERIT', 'NEED_BASED', 'SPORTS', 'SPECIAL', 'GOVERNMENT', 'OTHER'];

export function ScholarshipsTab() {
  const qc = useQueryClient();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [type, setType] = useState<ScholarshipType>('MERIT');

  const [awardScholarshipId, setAwardScholarshipId] = useState('');
  const [awardStudentId, setAwardStudentId] = useState('');
  const [awardAmount, setAwardAmount] = useState('');

  const list = useQuery({ queryKey: ['finance-scholarships'], queryFn: () => listScholarships() });
  const awards = useQuery({ queryKey: ['finance-awards'], queryFn: () => listAwards() });
  const { rows: scholarshipRows, pager: scholarshipPager } = usePaged(list.data ?? [], 'scholarships');
  const { rows: awardRows, pager: awardPager } = usePaged(awards.data ?? [], 'awards');
  const students = useQuery({
    queryKey: ['finance-award-students'],
    queryFn: () => listStudents({ limit: 1000 }).then((r) => r.data),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['finance-scholarships'] });
    qc.invalidateQueries({ queryKey: ['finance-awards'] });
  };

  const create = useMutation({
    mutationFn: () => createScholarship({ code, name, description: description || undefined, type, amount: Number(amount) }),
    onSuccess: () => {
      setCode('');
      setName('');
      setDescription('');
      setAmount('');
      invalidate();
    },
  });

  const award = useMutation({
    mutationFn: () =>
      createAward(awardScholarshipId, {
        studentProfileId: awardStudentId,
        amount: awardAmount ? Number(awardAmount) : undefined,
      }),
    onSuccess: () => {
      setAwardStudentId('');
      setAwardAmount('');
      invalidate();
    },
  });

  const toggle = useMutation({
    mutationFn: (s: Scholarship) => updateScholarship(s.id, { status: s.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' }),
    onSuccess: invalidate,
  });

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <CardShell title="Create scholarship" description="Define a funding programme that can be awarded to students." icon={<Plus className="h-5 w-5" />}>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Code</Label>
                <Input placeholder="SCH-MERIT-001" value={code} onChange={(e) => setCode(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Type</Label>
                <select value={type} onChange={(e) => setType(e.target.value as ScholarshipType)} className={selectCls}>
                  {SCHOLARSHIP_TYPES.map((t) => (
                    <option key={t} value={t}>{TitleCase(t)}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Name</Label>
              <Input placeholder="Merit Scholarship" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Amount</Label>
              <Input type="number" min="0" placeholder="10000" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Input placeholder="Optional" value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
            <Button size="sm" onClick={() => create.mutate()} disabled={create.isPending || !code || !name || !amount}>
              {create.isPending ? 'Saving…' : 'Create scholarship'}
            </Button>
            {create.isError ? <p className="text-sm text-destructive">{(create.error as Error).message}</p> : null}
          </div>
        </CardShell>

        <CardShell title="Award scholarship" description="Grant an active scholarship to a student. It applies to future tuition bills." icon={<UserPlus className="h-5 w-5" />}>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Scholarship</Label>
              <select value={awardScholarshipId} onChange={(e) => setAwardScholarshipId(e.target.value)} className={selectCls}>
                <option value="">Select scholarship…</option>
                {(list.data ?? []).filter((s) => s.status === 'ACTIVE').map((s) => (
                  <option key={s.id} value={s.id}>{s.name} ({fmt(s.amount)})</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Student</Label>
              <select value={awardStudentId} onChange={(e) => setAwardStudentId(e.target.value)} className={selectCls}>
                <option value="">Select student…</option>
                {(students.data ?? []).map((s) => (
                  <option key={s.id} value={s.id}>{s.user.firstName} {s.user.lastName} ({s.studentId})</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Amount (defaults to scholarship amount)</Label>
              <Input type="number" min="0" placeholder="Leave blank to use default" value={awardAmount} onChange={(e) => setAwardAmount(e.target.value)} />
            </div>
            <Button size="sm" onClick={() => award.mutate()} disabled={award.isPending || !awardScholarshipId || !awardStudentId}>
              {award.isPending ? 'Awarding…' : 'Award'}
            </Button>
            {award.isError ? <p className="text-sm text-destructive">{(award.error as Error).message}</p> : null}
          </div>
        </CardShell>
      </div>

      <CardShell title="Scholarships" icon={<Award className="h-5 w-5" />}>
        <div className="overflow-x-auto">
          <TableShell loading={list.isLoading} error={list.error as Error} headers={['Code', 'Name', 'Type', 'Amount', 'Awards', 'Status', '']}>
            {scholarshipRows.map((s: Scholarship) => (
              <TableRow key={s.id}>
                <TableCell className="font-mono text-sm">{s.code}</TableCell>
                <TableCell>
                  <div className="text-sm font-medium">{s.name}</div>
                  {s.description && <div className="text-xs text-muted-foreground">{s.description}</div>}
                </TableCell>
                <TableCell className="text-sm">{TitleCase(s.type)}</TableCell>
                <TableCell className="text-sm font-medium">{fmt(s.amount)}</TableCell>
                <TableCell className="text-sm">{s._count?.awards ?? 0}</TableCell>
                <TableCell><StatusBadge status={s.status} /></TableCell>
                <TableCell>
                  <Button variant="ghost" size="sm" onClick={() => toggle.mutate(s)}>
                    {s.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableShell>
        </div>
        <Pager {...scholarshipPager} />
      </CardShell>

      <CardShell title="Awards" icon={<UserPlus className="h-5 w-5" />}>
        <div className="overflow-x-auto">
          <TableShell loading={awards.isLoading} error={awards.error as Error} headers={['Student', 'Scholarship', 'Amount', 'Status', 'Awarded']}>
            {awardRows.map((a: StudentAward) => (
              <TableRow key={a.id}>
                <TableCell>
                  <div className="text-sm font-medium">{a.studentProfile.user.firstName} {a.studentProfile.user.lastName}</div>
                  <div className="text-xs text-muted-foreground font-mono">{a.studentProfile.studentId}</div>
                </TableCell>
                <TableCell className="text-sm">{a.scholarship.name}</TableCell>
                <TableCell className="text-sm font-medium">{fmt(a.amount)}</TableCell>
                <TableCell><StatusBadge status={a.status} /></TableCell>
                <TableCell className="text-sm text-muted-foreground">{new Date(a.awardedAt).toLocaleDateString()}</TableCell>
              </TableRow>
            ))}
          </TableShell>
        </div>
        <Pager {...awardPager} />
      </CardShell>
    </div>
  );
}