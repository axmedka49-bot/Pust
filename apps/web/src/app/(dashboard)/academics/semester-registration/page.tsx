'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Settings2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { listAll, type Field, type Row } from '@/lib/academics';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ConfirmDialog, type Confirmation } from '@/components/data/confirm-dialog';
import { FormDialog } from '@/components/data/form-dialog';
import { EmptyState, ErrorState, LoadingState } from '@/components/data/states';
import { PolicyDialog } from '@/components/academics/registration/policy-dialog';
import { ClearanceBadge } from '@/components/finance/clearance-badge';
import type { ClearanceStatus } from '@/lib/finance-api';

interface Candidate {
  id: string;
  studentId: string;
  name: string;
  program: string | null;
  batch: string | null;
  section: string | null;
  registrationId: string | null;
  registrationStatus: string | null;
  semesterNumber: number;
  balance: number;
  clearance?: ClearanceStatus;
  issues: { message: string; overridable?: boolean }[];
  eligible: boolean;
}

interface Result {
  registered: number;
  courses: number;
  failed: { studentId: string; reason: string }[];
}

const URL = '/api/v1/academics/semester-registrations';
const selectCls = 'h-9 w-full rounded-md border border-input bg-background px-3 text-sm';
const NONE = { academicYearId: '', semesterId: '', facultyId: '', departmentId: '', programId: '', batchId: '' };
const WITHDRAW_FIELDS: Field[] = [{ name: 'reason', label: 'Reason', type: 'textarea', required: true }];
const OVERRIDE_FIELDS: Field[] = [{ name: 'reason', label: 'Reason for waiving clearance', type: 'textarea', required: true }];

function useRows(path: string) {
  return useQuery({ queryKey: ['academics-refs', path, 'rows'], queryFn: () => listAll(path) });
}

function Select({ label, value, onChange, rows, all }: { label: string; value: string; onChange: (v: string) => void; rows: Row[] | undefined; all: string }) {
  return (
    <label className="space-y-1 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <select className={selectCls} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{all}</option>
        {rows?.map((r) => (
          <option key={r.id} value={r.id}>
            {r.name}
          </option>
        ))}
      </select>
    </label>
  );
}

export default function SemesterRegistrationPage() {
  const qc = useQueryClient();
  const [f, setF] = useState(NONE);
  const [search, setSearch] = useState('');
  const [registered, setRegistered] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);
  const [withCourses, setWithCourses] = useState(true);
  const [result, setResult] = useState<Result | null>(null);
  const [confirm, setConfirm] = useState<Confirmation | null>(null);
  const [policyOpen, setPolicyOpen] = useState(false);
  const [overriding, setOverriding] = useState<Candidate | null>(null);
  const [withdrawing, setWithdrawing] = useState<Candidate | null>(null);

  const years = useRows('academic-years');
  const semesters = useRows('semesters');
  const faculties = useRows('faculties');
  const departments = useRows('departments');
  const programs = useRows('programs');
  const batches = useRows('batches');

  // Choosing a parent clears the narrower choices under it.
  const set = (change: Partial<typeof NONE>) => {
    setF((v) => ({ ...v, ...change }));
    setPage(1);
    setResult(null);
  };
  useEffect(() => setSelected([]), [f, search, registered, page]);

  const filters = {
    semesterId: f.semesterId,
    facultyId: f.facultyId,
    departmentId: f.departmentId,
    programId: f.programId,
    batchId: f.batchId,
    search,
  };
  const list = useQuery({
    queryKey: ['registration-candidates', filters, registered, page],
    queryFn: () =>
      api<{ data: Candidate[]; meta: { total: number; totalPages: number; registered: number } }>(
        `${URL}?${new URLSearchParams({ ...filters, registered, page: String(page) })}`,
      ),
    enabled: Boolean(f.semesterId),
    placeholderData: keepPreviousData,
  });
  const rows = list.data?.data ?? [];
  const totalPages = Math.max(list.data?.meta.totalPages ?? 1, 1);
  const eligible = rows.filter((r) => r.eligible);
  const allChecked = eligible.length > 0 && eligible.every((r) => selected.includes(r.id));
  const scoped = Boolean(f.facultyId || f.departmentId || f.programId || f.batchId);

  const refresh = () => {
    setSelected([]);
    qc.invalidateQueries({ queryKey: ['registration-candidates'] });
    qc.invalidateQueries({ queryKey: ['academic-dashboard'] });
  };

  const register = useMutation({
    mutationFn: ({ path, body }: { path: string; body: object }) =>
      api<Result>(`${URL}${path}`, { method: 'POST', body: { ...body, registerCourses: withCourses } }),
    onSuccess: (r) => {
      setResult(r);
      setOverriding(null);
      toast.success(`${r.registered} student(s) registered`);
      refresh();
    },
    onError: (error: Error) => toast.error(error.message),
    onSettled: () => setConfirm(null),
  });

  const withdraw = useMutation({
    mutationFn: (reason: string) =>
      api(`${URL}/${withdrawing!.registrationId}/withdraw`, { method: 'POST', body: { reason } }),
    onSuccess: () => {
      toast.success('Registration withdrawn');
      setWithdrawing(null);
      refresh();
    },
  });

  const inDepartment = departments.data?.filter((d) => !f.facultyId || d.facultyId === f.facultyId);
  const inProgram = programs.data?.filter(
    (p) => (!f.departmentId || p.departmentId === f.departmentId) && (!f.facultyId || p.department?.facultyId === f.facultyId),
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Semester registration</h1>
          <p className="text-sm text-muted-foreground">Check eligibility and register students for a semester.</p>
        </div>
        <Button variant="outline" onClick={() => setPolicyOpen(true)}>
          <Settings2 /> Policy
        </Button>
      </div>

      <Card className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
        <Select label="Academic year" all="All years" rows={years.data} value={f.academicYearId}
          onChange={(v) => set({ academicYearId: v, semesterId: '' })} />
        <Select label="Semester *" all="Select a semester" value={f.semesterId} onChange={(v) => set({ semesterId: v })}
          rows={semesters.data?.filter((s) => !f.academicYearId || s.academicYearId === f.academicYearId)} />
        <Select label="Faculty" all="All faculties" rows={faculties.data} value={f.facultyId}
          onChange={(v) => set({ facultyId: v, departmentId: '', programId: '', batchId: '' })} />
        <Select label="Department" all="All departments" rows={inDepartment} value={f.departmentId}
          onChange={(v) => set({ departmentId: v, programId: '', batchId: '' })} />
        <Select label="Program" all="All programs" rows={inProgram} value={f.programId}
          onChange={(v) => set({ programId: v, batchId: '' })} />
        <Select label="Batch" all="All batches" value={f.batchId} onChange={(v) => set({ batchId: v })}
          rows={batches.data?.filter((b) => !f.programId || b.programId === f.programId)} />
      </Card>

      {result && result.failed.length > 0 && (
        <Card className="p-4 text-sm" role="status">
          <p className="font-medium">
            {result.registered} registered, {result.failed.length} not registered
          </p>
          <ul className="mt-2 max-h-48 overflow-y-auto">
            {result.failed.map((x) => (
              <li key={x.studentId}>
                {x.studentId}: <span className="text-muted-foreground">{x.reason}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {!f.semesterId ? (
        <Card>
          <EmptyState message="Select a semester to load students." />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 border-b p-3">
            <Input aria-label="Search students" placeholder="Search by name or number…" value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }} className="w-full sm:w-64" />
            <select aria-label="Registration" className={`${selectCls} sm:w-48`} value={registered}
              onChange={(e) => { setRegistered(e.target.value); setPage(1); }}>
              <option value="">Active students</option>
              <option value="no">Not yet registered</option>
              <option value="yes">Registered</option>
            </select>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={withCourses} onChange={(e) => setWithCourses(e.target.checked)} />
              Register compulsory courses
            </label>
            <div className="flex gap-2 sm:ml-auto">
              <Button size="sm" disabled={!selected.length || register.isPending}
                onClick={() => register.mutate({ path: '', body: { semesterId: f.semesterId, studentProfileIds: selected } })}>
                Register selected ({selected.length})
              </Button>
              <Button size="sm" variant="outline" disabled={!scoped || register.isPending}
                title={scoped ? undefined : 'Choose a faculty, department, program or batch first'}
                onClick={() =>
                  setConfirm({
                    title: 'Register all eligible students?',
                    description: 'Every eligible student matching the filters above is registered. Others are listed with the reason.',
                    confirmLabel: 'Register all eligible',
                    run: () => register.mutate({ path: '/bulk', body: filters }),
                  })
                }>
                Register all eligible
              </Button>
            </div>
          </div>

          {list.isLoading ? (
            <LoadingState />
          ) : list.isError ? (
            <ErrorState error={list.error} onRetry={() => list.refetch()} />
          ) : !rows.length ? (
            <EmptyState message="No students match these filters." />
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead className="w-10">
                    <input type="checkbox" aria-label="Select all eligible on this page" checked={allChecked}
                      disabled={!eligible.length}
                      onChange={() => setSelected(allChecked ? [] : eligible.map((r) => r.id))} />
                  </TableHead>
                  <TableHead>Student</TableHead>
                  <TableHead>Program</TableHead>
                  <TableHead>Batch</TableHead>
                  <TableHead>Semester no.</TableHead>
                  <TableHead>Overdue</TableHead>
                  <TableHead>Eligibility</TableHead>
                  <TableHead>
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => {
                  const registeredNow = r.registrationStatus && r.registrationStatus !== 'WITHDRAWN';
                  const waivable = r.issues.length > 0 && r.issues.every((i) => i.overridable);
                  return (
                    <TableRow key={r.id}>
                      <TableCell>
                        <input type="checkbox" aria-label={`Select ${r.name}`} disabled={!r.eligible}
                          checked={selected.includes(r.id)}
                          onChange={(e) => setSelected((c) => (e.target.checked ? [...c, r.id] : c.filter((x) => x !== r.id)))} />
                      </TableCell>
                      <TableCell>
                        <Link href={`/students/${r.id}`} className="text-primary hover:underline">{r.name}</Link>
                        <span className="block text-xs text-muted-foreground">{r.studentId}</span>
                      </TableCell>
                      <TableCell>{r.program ?? '—'}</TableCell>
                      <TableCell>{r.batch ? `${r.batch}${r.section ? ` / ${r.section}` : ''}` : '—'}</TableCell>
                      <TableCell>{r.semesterNumber}</TableCell>
                      <TableCell>
                        {r.clearance ? <ClearanceBadge status={r.clearance} /> : null}
                        {r.balance ? <div className="text-xs text-muted-foreground">{r.balance.toFixed(2)} owed</div> : null}
                      </TableCell>
                      <TableCell>
                        {registeredNow ? (
                          <Badge variant="secondary">{r.registrationStatus === 'COMPLETED' ? 'Completed' : 'Registered'}</Badge>
                        ) : r.eligible ? (
                          <Badge>Eligible</Badge>
                        ) : (
                          <span className="text-sm text-destructive">{r.issues.map((i) => i.message).join('; ')}</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        {r.registrationStatus === 'ENROLLED' && (
                          <Button size="sm" variant="ghost" onClick={() => { withdraw.reset(); setWithdrawing(r); }}>
                            Withdraw
                          </Button>
                        )}
                        {waivable && (
                          <Button size="sm" variant="ghost" onClick={() => setOverriding(r)}>
                            Override
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}

          <div className="flex items-center justify-between border-t p-3 text-sm text-muted-foreground">
            <span>
              {list.data?.meta.total ?? 0} students · {list.data?.meta.registered ?? 0} registered
            </span>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
              Page {page} of {totalPages}
              <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Next</Button>
            </div>
          </div>
        </Card>
      )}

      <PolicyDialog open={policyOpen} onClose={() => setPolicyOpen(false)} />
      <FormDialog
        open={Boolean(overriding)}
        title={`Register ${overriding?.name ?? ''} despite the balance`}
        fields={OVERRIDE_FIELDS}
        record={null}
        pending={register.isPending}
        error={null}
        onClose={() => setOverriding(null)}
        onSubmit={(v) =>
          register.mutate({ path: '', body: { semesterId: f.semesterId, studentProfileIds: [overriding!.id], overrideReason: v.reason } })
        }
      />
      <FormDialog
        open={Boolean(withdrawing)}
        title={`Withdraw ${withdrawing?.name ?? ''}`}
        fields={WITHDRAW_FIELDS}
        record={null}
        pending={withdraw.isPending}
        error={withdraw.isError ? (withdraw.error as Error).message : null}
        onClose={() => setWithdrawing(null)}
        onSubmit={(v) => withdraw.mutate(v.reason)}
      />
      <ConfirmDialog request={confirm} pending={register.isPending} onClose={() => setConfirm(null)} />
    </div>
  );
}
