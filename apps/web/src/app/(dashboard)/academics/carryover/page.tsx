'use client';

import { useState } from 'react';
import Link from 'next/link';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Settings2 } from 'lucide-react';
import { api } from '@/lib/api';
import { listAll } from '@/lib/academics';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { EmptyState, ErrorState, LoadingState } from '@/components/data/states';
import { PolicyDialog } from '@/components/academics/registration/policy-dialog';

interface Student {
  id: string;
  studentId: string;
  name: string;
  program: string | null;
  courses: string[];
  credits: number;
}

const selectCls = 'h-9 w-full rounded-md border border-input bg-background px-3 text-sm sm:w-56';

export default function CarryoverPage() {
  const [programId, setProgramId] = useState('');
  const [batchId, setBatchId] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [policyOpen, setPolicyOpen] = useState(false);

  const programs = useQuery({ queryKey: ['academics-refs', 'programs', 'rows'], queryFn: () => listAll('programs') });
  const batches = useQuery({ queryKey: ['academics-refs', 'batches', 'rows'], queryFn: () => listAll('batches') });
  const list = useQuery({
    queryKey: ['carryover-students', programId, batchId, search, page],
    queryFn: () =>
      api<{ data: Student[]; meta: { total: number; totalPages: number } }>(
        `/api/v1/academics/carryover?${new URLSearchParams({ programId, batchId, search, page: String(page) })}`,
      ),
    placeholderData: keepPreviousData,
  });
  const rows = list.data?.data ?? [];
  const totalPages = Math.max(list.data?.meta.totalPages ?? 1, 1);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Carryover and retakes</h1>
          <p className="text-sm text-muted-foreground">Students with failed courses still to be made up.</p>
        </div>
        <Button variant="outline" onClick={() => setPolicyOpen(true)}>
          <Settings2 /> Fees and rules
        </Button>
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b p-3">
          <Input aria-label="Search students" placeholder="Search by name or number…" value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }} className="w-full sm:w-64" />
          <select aria-label="Program" className={selectCls} value={programId}
            onChange={(e) => { setProgramId(e.target.value); setBatchId(''); setPage(1); }}>
            <option value="">All programs</option>
            {programs.data?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <select aria-label="Batch" className={selectCls} value={batchId}
            onChange={(e) => { setBatchId(e.target.value); setPage(1); }}>
            <option value="">All batches</option>
            {batches.data
              ?.filter((b) => !programId || b.programId === programId)
              .map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </div>

        {list.isLoading ? (
          <LoadingState />
        ) : list.isError ? (
          <ErrorState error={list.error} onRetry={() => list.refetch()} />
        ) : !rows.length ? (
          <EmptyState message="No students have outstanding failed courses." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead>Student</TableHead>
                <TableHead>Program</TableHead>
                <TableHead>Failed courses</TableHead>
                <TableHead>Credits</TableHead>
                <TableHead><span className="sr-only">Actions</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>
                    {r.name}
                    <span className="block text-xs text-muted-foreground">{r.studentId}</span>
                  </TableCell>
                  <TableCell>{r.program ?? '—'}</TableCell>
                  <TableCell>{r.courses.join(', ')}</TableCell>
                  <TableCell>{r.credits}</TableCell>
                  <TableCell className="text-right">
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/academics/carryover/${r.id}`}>Manage</Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}

        <div className="flex items-center justify-between border-t p-3 text-sm text-muted-foreground">
          <span>{list.data?.meta.total ?? 0} students</span>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
            Page {page} of {totalPages}
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Next</Button>
          </div>
        </div>
      </Card>

      <PolicyDialog open={policyOpen} onClose={() => setPolicyOpen(false)} />
    </div>
  );
}
