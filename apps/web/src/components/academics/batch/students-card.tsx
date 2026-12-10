'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Upload, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ConfirmDialog, type Confirmation } from '@/components/data/confirm-dialog';
import { EmptyState, ErrorState, LoadingState } from '@/components/data/states';
import { AddStudentsDialog } from './add-students-dialog';
import { ImportDialog } from './import-dialog';
import { selectCls, type Member, type Page, type Section } from './types';

export function StudentsCard({ batchId, sections, closed }: { batchId: string; sections: Section[]; closed: boolean }) {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);
  const [target, setTarget] = useState('');
  const [dialog, setDialog] = useState<'add' | 'import' | null>(null);
  const [confirm, setConfirm] = useState<Confirmation | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setTerm(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);
  // Selections only refer to rows that are on screen.
  useEffect(() => setSelected([]), [term, sectionId, page]);

  const list = useQuery({
    queryKey: ['batch-students', batchId, term, sectionId, page],
    queryFn: () =>
      api<Page<Member>>(
        `/api/v1/academics/batches/${batchId}/students?${new URLSearchParams({ search: term, sectionId, page: String(page) })}`,
      ),
    placeholderData: keepPreviousData,
  });
  const rows = list.data?.data ?? [];
  const totalPages = Math.max(list.data?.meta.totalPages ?? 1, 1);
  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const refresh = () => {
    setSelected([]);
    for (const key of ['batch-students', 'batch-detail', 'batch-candidates', 'academics', 'academic-dashboard']) {
      qc.invalidateQueries({ queryKey: [key] });
    }
  };

  const act = useMutation({
    mutationFn: ({ path, body }: { path: string; body: object; done: string }) =>
      api(`/api/v1/academics/batches/${batchId}/${path}`, { method: 'POST', body }),
    onSuccess: (_r, v) => {
      toast.success(v.done);
      refresh();
    },
    onError: (error: Error) => toast.error(error.message),
    onSettled: () => setConfirm(null),
  });

  const allChecked = rows.length > 0 && rows.every((r) => selected.includes(r.id));

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b p-3">
        <h2 className="font-semibold">Students</h2>
        {!closed && (
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setDialog('import')}>
              <Upload /> Import
            </Button>
            <Button size="sm" onClick={() => setDialog('add')}>
              <UserPlus /> Add students
            </Button>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 border-b p-3">
        <Input
          aria-label="Search students"
          placeholder="Search by name or number…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full sm:w-64"
        />
        <select
          aria-label="Section"
          className={selectCls}
          value={sectionId}
          onChange={(e) => {
            setSectionId(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Section: all</option>
          <option value="none">Without a section</option>
          {sections.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        {selected.length > 0 && !closed && (
          <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
            <span className="text-sm text-muted-foreground">{selected.length} selected</span>
            <select aria-label="Move to section" className={selectCls} value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="">Move to section…</option>
              <option value="none">No section</option>
              {sections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <Button
              size="sm"
              disabled={!target || act.isPending}
              onClick={() =>
                act.mutate({
                  path: 'students/section',
                  body: { studentProfileIds: selected, sectionId: target === 'none' ? null : target },
                  done: 'Section updated',
                })
              }
            >
              Move
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                setConfirm({
                  title: `Remove ${selected.length} student(s) from this batch?`,
                  description: 'Their records and history are kept. They can be added to a batch again.',
                  confirmLabel: 'Remove',
                  destructive: true,
                  run: () =>
                    act.mutate({
                      path: 'students/remove',
                      body: { studentProfileIds: selected },
                      done: 'Students removed from the batch',
                    }),
                })
              }
            >
              Remove from batch
            </Button>
          </div>
        )}
      </div>

      {list.isLoading ? (
        <LoadingState />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : !rows.length ? (
        <EmptyState message={term || sectionId ? 'No students match.' : 'No students in this batch yet.'} />
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50">
              {!closed && (
                <TableHead className="w-10">
                  <input
                    type="checkbox"
                    aria-label="Select all on this page"
                    checked={allChecked}
                    onChange={() => setSelected(allChecked ? [] : rows.map((r) => r.id))}
                  />
                </TableHead>
              )}
              <TableHead>Number</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Section</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>GPA</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((s) => (
              <TableRow key={s.id}>
                {!closed && (
                  <TableCell>
                    <input
                      type="checkbox"
                      aria-label={`Select ${s.name}`}
                      checked={selected.includes(s.id)}
                      onChange={(e) =>
                        setSelected((c) => (e.target.checked ? [...c, s.id] : c.filter((id) => id !== s.id)))
                      }
                    />
                  </TableCell>
                )}
                <TableCell>{s.studentId}</TableCell>
                <TableCell>
                  <Link href={`/students/${s.id}`} className="text-primary hover:underline">
                    {s.name}
                  </Link>
                </TableCell>
                <TableCell>{s.section ?? '—'}</TableCell>
                <TableCell className="capitalize">{s.status.toLowerCase()}</TableCell>
                <TableCell>{s.currentGpa?.toFixed(2) ?? '—'}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <div className="flex items-center justify-between border-t p-3 text-sm text-muted-foreground">
        <span>{list.data?.meta.total ?? 0} students</span>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Previous
          </Button>
          Page {page} of {totalPages}
          <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
            Next
          </Button>
        </div>
      </div>

      <AddStudentsDialog
        batchId={batchId}
        sections={sections}
        open={dialog === 'add'}
        onClose={() => setDialog(null)}
        onDone={refresh}
      />
      <ImportDialog
        batchId={batchId}
        sections={sections}
        open={dialog === 'import'}
        onClose={() => setDialog(null)}
        onDone={refresh}
      />
      <ConfirmDialog request={confirm} pending={act.isPending} onClose={() => setConfirm(null)} />
    </Card>
  );
}
