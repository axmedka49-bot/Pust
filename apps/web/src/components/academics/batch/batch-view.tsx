'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { humanize } from '@/lib/academics';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ConfirmDialog, type Confirmation } from '@/components/data/confirm-dialog';
import { EmptyState, ErrorState, LoadingState } from '@/components/data/states';
import { StatTile } from '@/components/data/stat-tile';
import { SectionsCard } from './sections-card';
import { StudentsCard } from './students-card';
import type { BatchDetail } from './types';

function Facts({ items }: { items: [string, string | number | null | undefined][] }) {
  return (
    <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="whitespace-pre-line font-medium">{value ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

function Counts({ title, label, rows, empty }: { title: string; label: string; rows: [string, number][]; empty: string }) {
  return (
    <Card className="overflow-hidden">
      <h2 className="border-b p-3 font-semibold">{title}</h2>
      {!rows.length ? (
        <EmptyState message={empty} />
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50">
              <TableHead>{label}</TableHead>
              <TableHead>Count</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(([name, count]) => (
              <TableRow key={name}>
                <TableCell>{name}</TableCell>
                <TableCell>{count}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Card>
  );
}

export function BatchView({ id }: { id: string }) {
  const qc = useQueryClient();
  const [confirm, setConfirm] = useState<Confirmation | null>(null);
  const batch = useQuery({
    queryKey: ['batch-detail', id],
    queryFn: () => api<BatchDetail>(`/api/v1/academics/batches/${id}`),
  });

  const setStatus = useMutation({
    mutationFn: (action: 'activate' | 'close') => api(`/api/v1/academics/batches/${id}/${action}`, { method: 'POST' }),
    onSuccess: () => {
      toast.success('Batch updated');
      qc.invalidateQueries({ queryKey: ['batch-detail'] });
      qc.invalidateQueries({ queryKey: ['academics'] });
      qc.invalidateQueries({ queryKey: ['academic-dashboard'] });
    },
    onError: (error: Error) => toast.error(error.message),
    onSettled: () => setConfirm(null),
  });

  if (batch.isLoading) return <LoadingState rows={8} />;
  if (batch.isError || !batch.data) return <ErrorState error={batch.error} onRetry={() => batch.refetch()} />;
  const b = batch.data;
  const closed = b.status === 'CLOSED';
  const gpa = (value: number | null) => value?.toFixed(2);

  const ask = (action: 'activate' | 'close') =>
    setConfirm({
      title: `${action === 'close' ? 'Close' : 'Activate'} ${b.name}?`,
      description:
        action === 'close'
          ? 'A closed batch keeps its students and history but cannot be changed.'
          : 'The batch is marked as active.',
      confirmLabel: action === 'close' ? 'Close batch' : 'Activate',
      run: () => setStatus.mutate(action),
    });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold">
            {b.name} <Badge variant={b.status === 'ACTIVE' ? 'default' : closed ? 'outline' : 'secondary'}>{humanize(b.status)}</Badge>
          </h1>
          <p className="text-sm text-muted-foreground">
            {b.code} · {b.program.name}
          </p>
        </div>
        <div className="flex gap-2">
          {b.status !== 'ACTIVE' && <Button onClick={() => ask('activate')}>Activate</Button>}
          {!closed && (
            <Button variant="outline" onClick={() => ask('close')}>
              Close batch
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Students" value={b.students} />
        <StatTile label="Capacity" value={b.capacity ?? 'No limit'} />
        <StatTile label="Classes" value={b.sections.length} />
        <StatTile label="Without a class now" value={b.unsectioned} />
      </div>

      <Card className="p-4">
        <Facts
          items={[
            ['Faculty', b.program.department.faculty.name],
            ['Department', b.program.department.name],
            ['Program', b.program.name],
            ['Admission year', b.admissionYear?.name],
            ['Starting semester', b.startingSemester?.name],
            ['Curriculum', b.curriculum?.name],
            ['Expected graduation', b.expectedGraduationYear],
            ['Description', b.description],
          ]}
        />
      </Card>

      <SectionsCard batchId={id} sections={b.sections} closed={closed} />
      <StudentsCard batchId={id} sections={b.sections} closed={closed} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Counts
          title="Current semester distribution"
          label="Semester"
          rows={b.distribution.map((d) => [d.semester, d.students])}
          empty="No members are enrolled in a semester."
        />
        <Counts
          title="Published grades"
          label="Grade"
          rows={b.performance.grades.map((g) => [g.grade, g.count])}
          empty="No published results yet."
        />
      </div>

      <Card className="space-y-3 p-4">
        <h2 className="font-semibold">GPA</h2>
        {b.performance.withGpa ? (
          <Facts
            items={[
              ['Average', gpa(b.performance.average)],
              ['Highest', gpa(b.performance.highest)],
              ['Lowest', gpa(b.performance.lowest)],
              ['Students with a GPA', b.performance.withGpa],
            ]}
          />
        ) : (
          <p className="text-sm text-muted-foreground">No GPA has been recorded for these students.</p>
        )}
      </Card>
      <ConfirmDialog request={confirm} pending={setStatus.isPending} onClose={() => setConfirm(null)} />
    </div>
  );
}
