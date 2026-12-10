'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { createEntity, deleteEntity, updateEntity, type Field, type Row } from '@/lib/academics';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ConfirmDialog, type Confirmation } from '@/components/data/confirm-dialog';
import { FormDialog } from '@/components/data/form-dialog';
import { EmptyState } from '@/components/data/states';
import type { Section } from './types';

const FIELDS: Field[] = [
  { name: 'name', label: 'Section name', type: 'text', required: true },
  { name: 'capacity', label: 'Capacity', type: 'number' },
];

export function SectionsCard({ batchId, sections, closed }: { batchId: string; sections: Section[]; closed: boolean }) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<{ record: Row | null } | null>(null);
  const [confirm, setConfirm] = useState<Confirmation | null>(null);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['batch-detail'] });
    qc.invalidateQueries({ queryKey: ['batch-students'] });
  };

  const save = useMutation({
    mutationFn: (values: Row) =>
      editing?.record
        ? updateEntity('batch-sections', editing.record.id, values)
        : createEntity('batch-sections', { ...values, batchId }),
    onSuccess: () => {
      toast.success('Section saved');
      setEditing(null);
      refresh();
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => deleteEntity('batch-sections', id),
    onSuccess: () => {
      toast.success('Section deleted');
      refresh();
    },
    onError: (error: Error) => toast.error(error.message),
    onSettled: () => setConfirm(null),
  });

  const open = (record: Row | null) => {
    save.reset();
    setEditing({ record });
  };

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between border-b p-3">
        <h2 className="font-semibold">Sections</h2>
        {!closed && (
          <Button size="sm" variant="outline" onClick={() => open(null)}>
            <Plus /> New section
          </Button>
        )}
      </div>
      {!sections.length ? (
        <EmptyState message="This batch has no sections." />
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50">
              <TableHead>Section</TableHead>
              <TableHead>Students</TableHead>
              <TableHead>Capacity</TableHead>
              <TableHead className="w-24">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sections.map((s) => (
              <TableRow key={s.id}>
                <TableCell className="font-medium">{s.name}</TableCell>
                <TableCell>{s._count.students}</TableCell>
                <TableCell>{s.capacity ?? 'No limit'}</TableCell>
                <TableCell>
                  {!closed && (
                    <div className="flex justify-end">
                      <Button variant="ghost" size="icon" aria-label={`Edit section ${s.name}`} onClick={() => open(s)}>
                        <Pencil />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete section ${s.name}`}
                        onClick={() =>
                          setConfirm({
                            title: `Delete section ${s.name}?`,
                            description: 'A section that still has students cannot be deleted.',
                            confirmLabel: 'Delete',
                            destructive: true,
                            run: () => remove.mutate(s.id),
                          })
                        }
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <FormDialog
        open={Boolean(editing)}
        title={editing?.record ? 'Edit section' : 'New section'}
        fields={FIELDS}
        record={editing?.record ?? null}
        pending={save.isPending}
        error={save.isError ? (save.error as Error).message : null}
        onClose={() => setEditing(null)}
        onSubmit={(values) => save.mutate(values)}
      />
      <ConfirmDialog request={confirm} pending={remove.isPending} onClose={() => setConfirm(null)} />
    </Card>
  );
}
