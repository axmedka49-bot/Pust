'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { formatDate, listAll, type Row } from '@/lib/academics';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { EmptyState, ErrorState, LoadingState } from '@/components/data/states';
import { RUN_STATUS_LABEL } from '@/components/academics/progression/outcomes';

interface Run {
  id: string;
  scope: string;
  status: string;
  createdAt: string;
  fromSemester: { name: string };
  toSemester: { name: string };
  _count: { entries: number };
}

const selectCls = 'h-9 w-full rounded-md border border-input bg-background px-3 text-sm';
const NONE = { fromSemesterId: '', toSemesterId: '', facultyId: '', departmentId: '', programId: '', batchId: '', sectionId: '' };

function useRows(path: string) {
  return useQuery({ queryKey: ['academics-refs', path, 'rows'], queryFn: () => listAll(path) });
}

function Select({ label, value, rows, all, onChange }: { label: string; value: string; rows: Row[] | undefined; all: string; onChange: (v: string) => void }) {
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

export default function ProgressionPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const [f, setF] = useState(NONE);
  const set = (change: Partial<typeof NONE>) => setF((v) => ({ ...v, ...change }));

  const semesters = useRows('semesters');
  const faculties = useRows('faculties');
  const departments = useRows('departments');
  const programs = useRows('programs');
  const batches = useRows('batches');
  const sections = useRows('batch-sections');
  const runs = useQuery({ queryKey: ['progression-runs'], queryFn: () => api<Run[]>('/api/v1/academics/progression/runs') });

  const create = useMutation({
    mutationFn: () => api<{ id: string }>('/api/v1/academics/progression/runs', { method: 'POST', body: f }),
    onSuccess: (run) => {
      toast.success('Students evaluated');
      qc.invalidateQueries({ queryKey: ['progression-runs'] });
      router.push(`/academics/progression/${run.id}`);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const regular = semesters.data?.filter((s) => s.type === 'REGULAR');

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Semester progression</h1>
        <p className="text-sm text-muted-foreground">
          Evaluate students from published results, review and approve, then move them to the next semester.
        </p>
      </div>

      <Card className="space-y-3 p-4">
        <h2 className="font-semibold">New evaluation</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Select label="From semester *" all="Select" rows={regular} value={f.fromSemesterId} onChange={(v) => set({ fromSemesterId: v })} />
          <Select label="To semester *" all="Select" rows={regular?.filter((s) => s.id !== f.fromSemesterId)} value={f.toSemesterId} onChange={(v) => set({ toSemesterId: v })} />
          <Select label="Faculty" all="All" rows={faculties.data} value={f.facultyId} onChange={(v) => set({ facultyId: v, departmentId: '', programId: '', batchId: '', sectionId: '' })} />
          <Select label="Department" all="All" rows={departments.data?.filter((d) => !f.facultyId || d.facultyId === f.facultyId)} value={f.departmentId} onChange={(v) => set({ departmentId: v, programId: '', batchId: '', sectionId: '' })} />
          <Select label="Program" all="All" rows={programs.data?.filter((p) => !f.departmentId || p.departmentId === f.departmentId)} value={f.programId} onChange={(v) => set({ programId: v, batchId: '', sectionId: '' })} />
          <Select label="Batch" all="All" rows={batches.data?.filter((b) => !f.programId || b.programId === f.programId)} value={f.batchId} onChange={(v) => set({ batchId: v, sectionId: '' })} />
          <Select label="Class" all="All" rows={f.batchId ? sections.data?.filter((s) => s.batchId === f.batchId && (!f.fromSemesterId || s.semesterId === f.fromSemesterId)) : []} value={f.sectionId} onChange={(v) => set({ sectionId: v })} />
        </div>
        <Button disabled={!f.fromSemesterId || !f.toSemesterId || create.isPending} onClick={() => create.mutate()}>
          {create.isPending ? 'Evaluating…' : 'Evaluate students'}
        </Button>
      </Card>

      <Card className="overflow-hidden">
        <h2 className="border-b p-3 font-semibold">Evaluations</h2>
        {runs.isLoading ? (
          <LoadingState />
        ) : runs.isError ? (
          <ErrorState error={runs.error} onRetry={() => runs.refetch()} />
        ) : !runs.data?.length ? (
          <EmptyState message="No evaluations yet." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead>Semesters</TableHead>
                <TableHead>Students in</TableHead>
                <TableHead>Count</TableHead>
                <TableHead>Created</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {runs.data.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>
                    <Link href={`/academics/progression/${r.id}`} className="text-primary hover:underline">
                      {r.fromSemester.name} → {r.toSemester.name}
                    </Link>
                  </TableCell>
                  <TableCell>{r.scope}</TableCell>
                  <TableCell>{r._count.entries}</TableCell>
                  <TableCell>{formatDate(r.createdAt)}</TableCell>
                  <TableCell>
                    <Badge variant={r.status === 'CANCELLED' ? 'outline' : r.status === 'EXECUTED' ? 'default' : 'secondary'}>
                      {RUN_STATUS_LABEL[r.status]}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
