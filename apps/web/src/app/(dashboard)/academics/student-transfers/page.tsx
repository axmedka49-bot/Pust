'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { assetList } from '@/lib/academics';
import { PageHeading } from '@/components/page-heading';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

interface Student {
  id: string;
  studentId: string;
  name: string;
  program: string | null;
  batch: string | null;
  shift: string | null;
  semester: string | null;
}

interface StudentPage {
  data: Student[];
  meta: { page: number; total: number; totalPages: number };
}

interface Movement {
  id: string;
  type: 'SHIFT' | 'BATCH' | 'SEMESTER' | 'SECTION';
  fromLabel: string | null;
  toLabel: string;
  reason: string | null;
  createdAt: string;
  studentProfile: { studentId: string; user: { firstName: string; lastName: string } };
}

type Action = 'shift' | 'batch' | 'semester';

const selectCls = 'h-9 rounded-md border border-input bg-background px-3 text-sm';

function useRefs(path: string) {
  return useQuery({ queryKey: ['academics-refs', path], queryFn: () => assetList(path) });
}

function Select({
  label,
  placeholder,
  value,
  onChange,
  options,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  options?: { id: string; label: string }[];
}) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className={selectCls}>
      <option value="">{placeholder}</option>
      {(options ?? []).map((o) => (
        <option key={o.id} value={o.id}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export default function StudentTransfersPage() {
  const qc = useQueryClient();
  const [filters, setFilters] = useState({ search: '', programId: '', batchId: '', shiftId: '' });
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);
  const [action, setAction] = useState<Action>('shift');
  const [target, setTarget] = useState('');
  const [fromSemesterId, setFromSemesterId] = useState('');
  const [reason, setReason] = useState('');

  const programs = useRefs('programs');
  const batches = useRefs('batches');
  const shifts = useRefs('shifts');
  const semesters = useRefs('semesters');
  const targets = { shift: shifts.data, batch: batches.data, semester: semesters.data }[action];

  const students = useQuery({
    queryKey: ['movement-students', filters, page],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page) });
      for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
      return api<StudentPage>(`/api/v1/academics/movements/students?${params}`);
    },
  });
  const history = useQuery({
    queryKey: ['movement-history'],
    queryFn: () => api<Movement[]>('/api/v1/academics/movements'),
  });

  const apply = useMutation({
    mutationFn: () => {
      const body = {
        studentProfileIds: selected,
        reason: reason || undefined,
        ...(action === 'shift' ? { shiftId: target } : {}),
        ...(action === 'batch' ? { batchId: target } : {}),
        ...(action === 'semester' ? { fromSemesterId, toSemesterId: target } : {}),
      };
      return api<{ moved: number; skipped: number }>(`/api/v1/academics/movements/${action}`, {
        method: 'POST',
        body,
      });
    },
    onSuccess: () => {
      setSelected([]);
      setReason('');
      qc.invalidateQueries({ queryKey: ['movement-students'] });
      qc.invalidateQueries({ queryKey: ['movement-history'] });
    },
  });

  // Changing what is listed or what will happen clears the selection and last result,
  // so nobody is moved while off screen.
  const reset = () => {
    setSelected([]);
    apply.reset();
  };
  const setFilter = (key: keyof typeof filters, value: string) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
    reset();
  };

  const rows = students.data?.data ?? [];
  const totalPages = students.data?.meta.totalPages ?? 1;
  const allSelected = rows.length > 0 && rows.every((s) => selected.includes(s.id));
  const canApply = selected.length > 0 && target && (action !== 'semester' || (fromSemesterId && fromSemesterId !== target));

  return (
    <div className="space-y-6">
      <PageHeading
        title="Student Transfers"
        description="Change a student's shift or batch, or move individual students to another semester."
        backHref="/academics"
        backLabel="Academic Admin"
      />

      <Card>
        <CardHeader>
          <CardTitle>Students</CardTitle>
          <CardDescription>
            {students.isLoading ? 'Loading…' : `${students.data?.meta.total ?? 0} active students · ${selected.length} selected`}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Input
              placeholder="Search name or student ID"
              value={filters.search}
              onChange={(e) => setFilter('search', e.target.value)}
              className="w-64"
            />
            <Select label="Program" placeholder="All programs" value={filters.programId} onChange={(v) => setFilter('programId', v)} options={programs.data} />
            <Select label="Batch" placeholder="All batches" value={filters.batchId} onChange={(v) => setFilter('batchId', v)} options={batches.data} />
            <Select label="Shift" placeholder="All shifts" value={filters.shiftId} onChange={(v) => setFilter('shiftId', v)} options={shifts.data} />
          </div>

          {students.isError ? (
            <p className="text-sm text-destructive">Failed to load. {(students.error as Error).message}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <input
                      type="checkbox"
                      aria-label="Select all on this page"
                      checked={allSelected}
                      onChange={() => setSelected(allSelected ? [] : rows.map((s) => s.id))}
                    />
                  </TableHead>
                  <TableHead>Student</TableHead>
                  <TableHead>Program</TableHead>
                  <TableHead>Batch</TableHead>
                  <TableHead>Shift</TableHead>
                  <TableHead>Semester</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell>
                      <input
                        type="checkbox"
                        aria-label={`Select ${s.name}`}
                        checked={selected.includes(s.id)}
                        onChange={() =>
                          setSelected((ids) => (ids.includes(s.id) ? ids.filter((id) => id !== s.id) : [...ids, s.id]))
                        }
                      />
                    </TableCell>
                    <TableCell>
                      <div className="text-sm font-medium">{s.name}</div>
                      <div className="font-mono text-xs text-muted-foreground">{s.studentId}</div>
                    </TableCell>
                    <TableCell>{s.program ?? '—'}</TableCell>
                    <TableCell>{s.batch ?? '—'}</TableCell>
                    <TableCell>{s.shift ?? '—'}</TableCell>
                    <TableCell>{s.semester ?? '—'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-end gap-2 text-sm">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => { setPage(page - 1); reset(); }}>
                Previous
              </Button>
              Page {page} of {totalPages}
              <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => { setPage(page + 1); reset(); }}>
                Next
              </Button>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 border-t pt-4">
            <select
              aria-label="Action"
              value={action}
              onChange={(e) => {
                setAction(e.target.value as Action);
                setTarget('');
                apply.reset();
              }}
              className={selectCls}
            >
              <option value="shift">Change shift</option>
              <option value="batch">Assign batch</option>
              <option value="semester">Move semester</option>
            </select>
            {action === 'semester' && (
              <Select label="From semester" placeholder="From semester…" value={fromSemesterId} onChange={setFromSemesterId} options={semesters.data} />
            )}
            <Select
              label="Target"
              placeholder={action === 'semester' ? 'To semester…' : `New ${action}…`}
              value={target}
              onChange={setTarget}
              options={targets}
            />
            <Input placeholder="Reason (optional)" value={reason} onChange={(e) => setReason(e.target.value)} className="w-64" />
            <Button size="sm" disabled={!canApply || apply.isPending} onClick={() => apply.mutate()}>
              {apply.isPending ? 'Applying…' : `Apply to ${selected.length}`}
            </Button>
          </div>
          {action === 'semester' && (
            <p className="text-xs text-muted-foreground">
              The old semester is marked withdrawn and its course registrations are dropped. To move a whole group forward, use Semester Promotion.
            </p>
          )}
          {apply.isError && <p className="text-sm text-destructive">{(apply.error as Error).message}</p>}
          {apply.isSuccess && (
            <p className="text-sm text-muted-foreground">
              {apply.data.moved} moved{apply.data.skipped ? `, ${apply.data.skipped} skipped (nothing to change)` : ''}.
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>History</CardTitle>
          <CardDescription>The 50 most recent changes.</CardDescription>
        </CardHeader>
        <CardContent>
          {!history.data?.length ? (
            <p className="text-sm text-muted-foreground">No changes yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Student</TableHead>
                  <TableHead>Change</TableHead>
                  <TableHead>Reason</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {history.data.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell>{new Date(m.createdAt).toLocaleDateString()}</TableCell>
                    <TableCell>
                      {m.studentProfile.user.firstName} {m.studentProfile.user.lastName} ({m.studentProfile.studentId})
                    </TableCell>
                    <TableCell>
                      {m.type.toLowerCase()}: {m.fromLabel ?? 'none'} → {m.toLabel}
                    </TableCell>
                    <TableCell>{m.reason ?? '—'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
