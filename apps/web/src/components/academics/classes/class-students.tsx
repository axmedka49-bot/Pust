'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { type ListResult } from '@/lib/academics';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ConfirmDialog, type Confirmation } from '@/components/data/confirm-dialog';
import { EmptyState, ErrorState, LoadingState } from '@/components/data/states';
import { selectCls, type ClassRow } from './shared';

interface Student {
  id: string;
  studentId: string;
  name: string;
  status: string;
}

/** A searchable, paged list of students with checkboxes. */
function useStudents(path: string, enabled = true) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);
  const list = useQuery({
    queryKey: ['class-students', path, search, page],
    queryFn: () => api<ListResult<Student>>(`${path}?${new URLSearchParams({ search, page: String(page) })}`),
    enabled,
    placeholderData: keepPreviousData,
  });
  const totalPages = Math.max(list.data?.meta.totalPages ?? 1, 1);
  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);
  return {
    list,
    rows: list.data?.data ?? [],
    search,
    page,
    totalPages,
    selected,
    setSelected,
    setSearch: (value: string) => {
      setSearch(value);
      setPage(1);
    },
    setPage,
    toggle: (id: string, on: boolean) => setSelected((c) => (on ? [...c, id] : c.filter((x) => x !== id))),
  };
}

type Students = ReturnType<typeof useStudents>;

function Pages({ s }: { s: Students }) {
  return (
    <div className="flex items-center justify-end gap-2 text-sm text-muted-foreground">
      <Button variant="outline" size="sm" disabled={s.page <= 1} onClick={() => s.setPage(s.page - 1)}>
        Previous
      </Button>
      Page {s.page} of {s.totalPages}
      <Button variant="outline" size="sm" disabled={s.page >= s.totalPages} onClick={() => s.setPage(s.page + 1)}>
        Next
      </Button>
    </div>
  );
}

export function ClassStudents({ section }: { section: ClassRow }) {
  const qc = useQueryClient();
  const base = `/api/v1/academics/classes/${section.id}`;
  const members = useStudents(`${base}/students`);
  const [adding, setAdding] = useState(false);
  const candidates = useStudents(`${base}/candidates`, adding);
  const [target, setTarget] = useState('');
  const [confirm, setConfirm] = useState<Confirmation | null>(null);
  const editable = !section.locked;

  // Other classes of the same batch and semester can receive transfers.
  const siblings = useQuery({
    queryKey: ['classes', 'siblings', section.batchId, section.semesterId],
    queryFn: () =>
      api<ListResult<ClassRow>>(
        `/api/v1/academics/classes?${new URLSearchParams({ batchId: section.batchId, semesterId: section.semesterId ?? '' })}`,
      ),
    enabled: Boolean(section.semesterId),
  });
  const targets = (siblings.data?.data ?? []).filter((c) => c.id !== section.id && c.active);

  const act = useMutation({
    mutationFn: ({ path, body }: { path: string; body: object; done: string }) =>
      api(`${base}/${path}`, { method: 'POST', body }),
    onSuccess: (_r, v) => {
      toast.success(v.done);
      members.setSelected([]);
      candidates.setSelected([]);
      setAdding(false);
      for (const key of ['class', 'classes', 'class-students', 'batch-detail', 'batch-students']) {
        qc.invalidateQueries({ queryKey: [key] });
      }
    },
    onError: (error: Error) => toast.error(error.message),
    onSettled: () => setConfirm(null),
  });

  const allChecked = members.rows.length > 0 && members.rows.every((r) => members.selected.includes(r.id));

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b p-3">
        <h2 className="font-semibold">Students</h2>
        {editable && section.active && (
          <Button
            size="sm"
            onClick={() => {
              candidates.setSelected([]);
              candidates.setSearch('');
              setAdding(true);
            }}
          >
            <UserPlus /> Add students
          </Button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 border-b p-3">
        <Input
          aria-label="Search students"
          placeholder="Search by name or number…"
          value={members.search}
          onChange={(e) => {
            members.setSearch(e.target.value);
            members.setSelected([]);
          }}
          className="w-full sm:w-64"
        />
        {editable && members.selected.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
            <span className="text-sm text-muted-foreground">{members.selected.length} selected</span>
            <select aria-label="Transfer to class" className={`${selectCls} w-auto`} value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="">Transfer to…</option>
              {targets.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.remaining ?? '∞'} places left)
                </option>
              ))}
            </select>
            <Button
              size="sm"
              disabled={!target || act.isPending}
              onClick={() =>
                act.mutate({
                  path: 'students/transfer',
                  body: { studentProfileIds: members.selected, targetId: target },
                  done: 'Students transferred',
                })
              }
            >
              Transfer
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                setConfirm({
                  title: `Remove ${members.selected.length} student(s) from ${section.name}?`,
                  description: 'They stay in the batch and can be assigned to a class again.',
                  confirmLabel: 'Remove',
                  destructive: true,
                  run: () =>
                    act.mutate({
                      path: 'students/remove',
                      body: { studentProfileIds: members.selected },
                      done: 'Students removed from the class',
                    }),
                })
              }
            >
              Remove
            </Button>
          </div>
        )}
      </div>

      {members.list.isLoading ? (
        <LoadingState />
      ) : members.list.isError ? (
        <ErrorState error={members.list.error} onRetry={() => members.list.refetch()} />
      ) : !members.rows.length ? (
        <EmptyState message={members.search ? 'No students match.' : 'No students in this class yet.'} />
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50">
              {editable && (
                <TableHead className="w-10">
                  <input
                    type="checkbox"
                    aria-label="Select all on this page"
                    checked={allChecked}
                    onChange={() => members.setSelected(allChecked ? [] : members.rows.map((r) => r.id))}
                  />
                </TableHead>
              )}
              <TableHead>Number</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {members.rows.map((s) => (
              <TableRow key={s.id}>
                {editable && (
                  <TableCell>
                    <input
                      type="checkbox"
                      aria-label={`Select ${s.name}`}
                      checked={members.selected.includes(s.id)}
                      onChange={(e) => members.toggle(s.id, e.target.checked)}
                    />
                  </TableCell>
                )}
                <TableCell>{s.studentId}</TableCell>
                <TableCell>
                  <Link href={`/students/${s.id}`} className="text-primary hover:underline">
                    {s.name}
                  </Link>
                </TableCell>
                <TableCell className="capitalize">{s.status.toLowerCase()}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <div className="flex items-center justify-between border-t p-3 text-sm text-muted-foreground">
        <span>{members.list.data?.meta.total ?? 0} students</span>
        <Pages s={members} />
      </div>

      <Dialog open={adding} onOpenChange={(next) => !next && setAdding(false)}>
        <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add students to {section.name}</DialogTitle>
            <DialogDescription>
              Students of {section.batch.name} who have no class in {section.semester?.name}.{' '}
              {section.remaining !== null && `${section.remaining} places left. `}
              <Link href={`/academics/batches/${section.batchId}`} className="text-primary hover:underline">
                Add students to the batch first
              </Link>{' '}
              if someone is missing.
            </DialogDescription>
          </DialogHeader>
          <Input
            aria-label="Search students to add"
            placeholder="Search by name or number…"
            value={candidates.search}
            onChange={(e) => candidates.setSearch(e.target.value)}
          />
          <div className="max-h-72 overflow-y-auto rounded-md border">
            {candidates.list.isLoading ? (
              <LoadingState rows={3} />
            ) : candidates.list.isError ? (
              <ErrorState error={candidates.list.error} onRetry={() => candidates.list.refetch()} />
            ) : !candidates.rows.length ? (
              <EmptyState message="No students of this batch are waiting for a class." />
            ) : (
              <>
                <label className="flex items-center gap-3 border-b bg-muted/50 px-3 py-2 text-sm font-medium">
                  <input
                    type="checkbox"
                    checked={candidates.rows.every((r) => candidates.selected.includes(r.id))}
                    onChange={(e) =>
                      candidates.setSelected((c) => {
                        const shown = candidates.rows.map((r) => r.id);
                        const others = c.filter((id) => !shown.includes(id));
                        return e.target.checked ? [...others, ...shown] : others;
                      })
                    }
                  />
                  Select all on this page
                </label>
                {candidates.rows.map((s) => (
                  <label key={s.id} className="flex items-center gap-3 border-b px-3 py-2 text-sm last:border-0">
                    <input
                      type="checkbox"
                      checked={candidates.selected.includes(s.id)}
                      onChange={(e) => candidates.toggle(s.id, e.target.checked)}
                    />
                    <span className="text-muted-foreground">{s.studentId}</span>
                    {s.name}
                  </label>
                ))}
              </>
            )}
          </div>
          {candidates.totalPages > 1 && <Pages s={candidates} />}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setAdding(false)}>
              Cancel
            </Button>
            <Button
              disabled={!candidates.selected.length || act.isPending}
              onClick={() =>
                act.mutate({
                  path: 'students',
                  body: { studentProfileIds: candidates.selected },
                  done: 'Students added to the class',
                })
              }
            >
              Add {candidates.selected.length || ''} student(s)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDialog request={confirm} pending={act.isPending} onClose={() => setConfirm(null)} />
    </Card>
  );
}
