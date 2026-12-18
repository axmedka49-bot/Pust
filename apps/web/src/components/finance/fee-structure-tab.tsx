'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Tag } from 'lucide-react';
import {
  createFeeStructure,
  listFeeStructures,
  updateFeeStructure,
  type FeeStructure,
  type FeeType,
} from '@/lib/finance-api';
import { assetList } from '@/lib/academics';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Pager, usePaged } from './pager';
import { StatusBadge, CardShell, TableShell, TitleCase, fmt, selectCls } from './shared';
import { TableRow, TableCell } from '@/components/ui/table';

const FEE_TYPES: FeeType[] = ['TUITION', 'REGISTRATION', 'ACCOMMODATION', 'LIBRARY', 'LAB', 'SPORTS', 'MEDICAL', 'OTHER'];

export function FeeStructureTab() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [type, setType] = useState<string>('');

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [feeType, setFeeType] = useState<FeeType>('TUITION');
  const [frequency, setFrequency] = useState('PER_SEMESTER');
  const [applyTo, setApplyTo] = useState('ALL');
  const [programId, setProgramId] = useState('');
  const [facultyId, setFacultyId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [yearOfStudy, setYearOfStudy] = useState('');
  const [academicYearId, setAcademicYearId] = useState('');
  const [semesterNumber, setSemesterNumber] = useState('');
  const [batchId, setBatchId] = useState('');
  const [studentType, setStudentType] = useState<'ALL' | 'NEW' | 'CONTINUING'>('ALL');

  const list = useQuery({
    queryKey: ['finance-fee-structures', search, type],
    queryFn: () => listFeeStructures({ search: search || undefined, type: type || undefined }),
  });
  const programs = useQuery({ queryKey: ['finance-programs'], queryFn: () => assetList('programs') });
  const faculties = useQuery({ queryKey: ['finance-faculties'], queryFn: () => assetList('faculties') });
  const departments = useQuery({ queryKey: ['finance-departments'], queryFn: () => assetList('departments') });
  const years = useQuery({ queryKey: ['finance-academic-years'], queryFn: () => assetList('academic-years') });
  const batches = useQuery({ queryKey: ['finance-batches'], queryFn: () => assetList('batches') });

  const { rows: feeRows, pager } = usePaged(list.data ?? [], 'fee structures');
  const invalidate = () => qc.invalidateQueries({ queryKey: ['finance-fee-structures'] });

  const create = useMutation({
    mutationFn: () =>
      createFeeStructure({
        code,
        name,
        description: description || undefined,
        type: feeType,
        amount: Number(amount),
        frequency,
        applyTo: applyTo as 'ALL',
        programId: applyTo === 'PROGRAM' ? programId || undefined : undefined,
        facultyId: applyTo === 'FACULTY' ? facultyId || undefined : undefined,
        departmentId: applyTo === 'DEPARTMENT' ? departmentId || undefined : undefined,
        yearOfStudy: applyTo === 'YEAR_OF_STUDY' && yearOfStudy ? Number(yearOfStudy) : undefined,
        academicYearId: academicYearId || undefined,
        semesterNumber: semesterNumber ? Number(semesterNumber) : undefined,
        batchId: batchId || undefined,
        studentType,
      }),
    onSuccess: () => {
      setCode('');
      setName('');
      setDescription('');
      setAmount('');
      setProgramId('');
      setFacultyId('');
      setDepartmentId('');
      setYearOfStudy('');
      setAcademicYearId('');
      setSemesterNumber('');
      setBatchId('');
      setStudentType('ALL');
      invalidate();
    },
  });

  const toggle = useMutation({
    mutationFn: (fee: FeeStructure) => updateFeeStructure(fee.id, { active: !fee.active }),
    onSuccess: invalidate,
  });

  return (
    <div className="space-y-6">
      <CardShell
        title="Add fee structure"
        description="Define a fee template. When billed to a student it becomes an invoice."
        icon={<Plus className="h-5 w-5" />}
      >
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="space-y-1.5">
            <Label>Code</Label>
            <Input placeholder="TUITION-BSC-CS" value={code} onChange={(e) => setCode(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Name</Label>
            <Input placeholder="Tuition Fee" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Type</Label>
            <select value={feeType} onChange={(e) => setFeeType(e.target.value as FeeType)} className={selectCls}>
              {FEE_TYPES.map((t) => (
                <option key={t} value={t}>{TitleCase(t)}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label>Amount</Label>
            <Input type="number" min="0" placeholder="45000" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Frequency</Label>
            <select value={frequency} onChange={(e) => setFrequency(e.target.value)} className={selectCls}>
              <option value="PER_SEMESTER">Per semester</option>
              <option value="PER_YEAR">Per year</option>
              <option value="ONCE">Once</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label>Applies to</Label>
            <select value={applyTo} onChange={(e) => setApplyTo(e.target.value)} className={selectCls}>
              <option value="ALL">All students</option>
              <option value="PROGRAM">Program</option>
              <option value="FACULTY">Faculty</option>
              <option value="DEPARTMENT">Department</option>
              <option value="YEAR_OF_STUDY">Year of study</option>
            </select>
          </div>
          {applyTo === 'PROGRAM' && (
            <div className="space-y-1.5">
              <Label>Program</Label>
              <select value={programId} onChange={(e) => setProgramId(e.target.value)} className={selectCls}>
                <option value="">Select…</option>
                {(programs.data ?? []).map((p) => (
                  <option key={p.id} value={p.id}>{p.label}</option>
                ))}
              </select>
            </div>
          )}
          {applyTo === 'FACULTY' && (
            <div className="space-y-1.5">
              <Label>Faculty</Label>
              <select value={facultyId} onChange={(e) => setFacultyId(e.target.value)} className={selectCls}>
                <option value="">Select…</option>
                {(faculties.data ?? []).map((f) => (
                  <option key={f.id} value={f.id}>{f.label}</option>
                ))}
              </select>
            </div>
          )}
          {applyTo === 'DEPARTMENT' && (
            <div className="space-y-1.5">
              <Label>Department</Label>
              <select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} className={selectCls}>
                <option value="">Select…</option>
                {(departments.data ?? []).map((d) => (
                  <option key={d.id} value={d.id}>{d.label}</option>
                ))}
              </select>
            </div>
          )}
          {applyTo === 'YEAR_OF_STUDY' && (
            <div className="space-y-1.5">
              <Label>Year of study</Label>
              <Input type="number" min="1" placeholder="1" value={yearOfStudy} onChange={(e) => setYearOfStudy(e.target.value)} />
            </div>
          )}
        </div>
        <p className="mb-2 mt-5 text-sm font-medium">Only charge it when… <span className="font-normal text-muted-foreground">(leave empty to charge it every time)</span></p>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="space-y-1.5">
            <Label>Academic year</Label>
            <select value={academicYearId} onChange={(e) => setAcademicYearId(e.target.value)} className={selectCls}>
              <option value="">Any year</option>
              {(years.data ?? []).map((y) => <option key={y.id} value={y.id}>{y.label}</option>)}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label>Semester of the year</Label>
            <select value={semesterNumber} onChange={(e) => setSemesterNumber(e.target.value)} className={selectCls}>
              <option value="">Any semester</option>
              <option value="1">Semester 1</option>
              <option value="2">Semester 2</option>
              <option value="3">Semester 3</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label>Batch</Label>
            <select value={batchId} onChange={(e) => setBatchId(e.target.value)} className={selectCls}>
              <option value="">Any batch</option>
              {(batches.data ?? []).map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label>Student</Label>
            <select value={studentType} onChange={(e) => setStudentType(e.target.value as 'ALL')} className={selectCls}>
              <option value="ALL">New and continuing</option>
              <option value="NEW">New students only</option>
              <option value="CONTINUING">Continuing students only</option>
            </select>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Input placeholder="Description (optional)" value={description} onChange={(e) => setDescription(e.target.value)} className="max-w-md" />
          <Button size="sm" onClick={() => create.mutate()} disabled={create.isPending || !code || !name || !amount}>
            {create.isPending ? 'Saving…' : 'Save fee'}
          </Button>
          {create.isError ? <span className="text-sm text-destructive">{(create.error as Error).message}</span> : null}
        </div>
      </CardShell>

      <CardShell
        title="Fee structures"
        icon={<Tag className="h-5 w-5" />}
        action={
          <div className="flex gap-2">
            <Input placeholder="Search…" value={search} onChange={(e) => setSearch(e.target.value)} className="w-44" />
            <select value={type} onChange={(e) => setType(e.target.value)} className={selectCls}>
              <option value="">All types</option>
              {FEE_TYPES.map((t) => (
                <option key={t} value={t}>{TitleCase(t)}</option>
              ))}
            </select>
          </div>
        }
      >
        <div className="overflow-x-auto">
          <TableShell loading={list.isLoading} error={list.error as Error} headers={['Code', 'Name', 'Type', 'Amount', 'Scope', 'Year', 'Status', '']}>
            {feeRows.map((fee: FeeStructure) => (
              <TableRow key={fee.id}>
                <TableCell className="font-mono text-sm">{fee.code}</TableCell>
                <TableCell>
                  <div className="text-sm font-medium">{fee.name}</div>
                  {fee.description && <div className="text-xs text-muted-foreground">{fee.description}</div>}
                </TableCell>
                <TableCell className="text-sm">{TitleCase(fee.type)}</TableCell>
                <TableCell className="text-sm font-medium">{fmt(fee.amount)}</TableCell>
                <TableCell className="text-sm">
                  {TitleCase(fee.applyTo)}
                  {fee.program ? ` · ${fee.program.name}` : null}
                  {fee.faculty ? ` · ${fee.faculty.name}` : null}
                  {fee.department ? ` · ${fee.department.name}` : null}
                  {fee.academicYear ? <div className="text-xs text-muted-foreground">Year {fee.academicYear.name}</div> : null}
                  {fee.semesterNumber ? <div className="text-xs text-muted-foreground">Semester {fee.semesterNumber}</div> : null}
                  {fee.batch ? <div className="text-xs text-muted-foreground">Batch {fee.batch.name}</div> : null}
                  {fee.studentType !== 'ALL' ? <div className="text-xs text-muted-foreground">{fee.studentType === 'NEW' ? 'New students' : 'Continuing students'}</div> : null}
                </TableCell>
                <TableCell className="text-sm">{fee.yearOfStudy ?? '—'}</TableCell>
                <TableCell>
                  <StatusBadge status={fee.active ? 'ACTIVE' : 'INACTIVE'} />
                </TableCell>
                <TableCell>
                  <Button variant="ghost" size="sm" onClick={() => toggle.mutate(fee)}>
                    {fee.active ? 'Disable' : 'Enable'}
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableShell>
        </div>
        <Pager {...pager} />
      </CardShell>
    </div>
  );
}