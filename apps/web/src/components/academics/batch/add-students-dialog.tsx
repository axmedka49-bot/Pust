'use client';

import { useEffect, useState } from 'react';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { EmptyState, ErrorState, LoadingState } from '@/components/data/states';
import { classLabel, openClasses, selectCls, type Member, type Page, type Section } from './types';

export interface MembershipDialogProps {
  batchId: string;
  sections: Section[];
  open: boolean;
  onClose: () => void;
  onDone: () => void;
}

export function AddStudentsDialog({ batchId, sections, open, onClose, onDone }: MembershipDialogProps) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);
  const [sectionId, setSectionId] = useState('');

  useEffect(() => {
    if (!open) return;
    setSearch('');
    setPage(1);
    setSelected([]);
    setSectionId('');
  }, [open]);

  const candidates = useQuery({
    queryKey: ['batch-candidates', batchId, search, page],
    queryFn: () =>
      api<Page<Member>>(
        `/api/v1/academics/batches/${batchId}/candidates?${new URLSearchParams({ search, page: String(page) })}`,
      ),
    enabled: open,
    placeholderData: keepPreviousData,
  });

  const add = useMutation({
    mutationFn: () =>
      api<{ moved: number }>(`/api/v1/academics/batches/${batchId}/students`, {
        method: 'POST',
        body: { studentProfileIds: selected, sectionId: sectionId || undefined },
      }),
    onSuccess: (result) => {
      toast.success(`${result.moved} student(s) added`);
      onDone();
      onClose();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const rows = candidates.data?.data ?? [];
  const totalPages = Math.max(candidates.data?.meta.totalPages ?? 1, 1);

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add students</DialogTitle>
          <DialogDescription>Active students of this program who are not in a batch.</DialogDescription>
        </DialogHeader>
        <Input
          aria-label="Search students"
          placeholder="Search by name or number…"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <div className="max-h-64 overflow-y-auto rounded-md border">
          {candidates.isLoading ? (
            <LoadingState rows={3} />
          ) : candidates.isError ? (
            <ErrorState error={candidates.error} onRetry={() => candidates.refetch()} />
          ) : !rows.length ? (
            <EmptyState message="No students are waiting for a batch in this program." />
          ) : (
            rows.map((s) => (
              <label key={s.id} className="flex items-center gap-3 border-b px-3 py-2 text-sm last:border-0">
                <input
                  type="checkbox"
                  checked={selected.includes(s.id)}
                  onChange={(e) =>
                    setSelected((c) => (e.target.checked ? [...c, s.id] : c.filter((id) => id !== s.id)))
                  }
                />
                <span className="text-muted-foreground">{s.studentId}</span>
                {s.name}
              </label>
            ))
          )}
        </div>
        {totalPages > 1 && (
          <div className="flex items-center justify-end gap-2 text-sm text-muted-foreground">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              Previous
            </Button>
            Page {page} of {totalPages}
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
              Next
            </Button>
          </div>
        )}
        <select aria-label="Class" className={selectCls} value={sectionId} onChange={(e) => setSectionId(e.target.value)}>
          <option value="">No class yet</option>
          {openClasses(sections).map((s) => (
            <option key={s.id} value={s.id}>
              {classLabel(s)}
            </option>
          ))}
        </select>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!selected.length || add.isPending} onClick={() => add.mutate()}>
            {add.isPending ? 'Adding…' : `Add ${selected.length || ''} student(s)`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
