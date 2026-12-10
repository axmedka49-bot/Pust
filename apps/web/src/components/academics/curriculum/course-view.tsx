'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { humanize, type Field, type Row } from '@/lib/academics';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ConfirmDialog, type Confirmation } from '@/components/data/confirm-dialog';
import { FormDialog } from '@/components/data/form-dialog';
import { EmptyState, ErrorState, LoadingState } from '@/components/data/states';

interface Brief {
  id: string;
  code: string;
  title: string;
  credits: number;
  note?: string | null;
}

interface Course extends Brief {
  type: string;
  level: number | null;
  description: string | null;
  active: boolean;
  departmentInfo: { name: string } | null;
  courseCategory: { name: string } | null;
  prerequisites: Brief[];
  requiredBy: Brief[];
  equivalents: Brief[];
  curricula: { id: string; name: string; program: string; status: string; semesterNumber: number; required: boolean }[];
}

type Relation = 'prerequisites' | 'equivalencies';

const courseField: Field = { name: 'courseId', label: 'Course', type: 'select', optionsFrom: 'courses', required: true };
const FIELDS: Record<Relation, Field[]> = {
  prerequisites: [courseField],
  equivalencies: [courseField, { name: 'note', label: 'Note', type: 'textarea' }],
};

function CourseList({
  title,
  courses,
  empty,
  onAdd,
  onRemove,
}: {
  title: string;
  courses: Brief[];
  empty: string;
  onAdd?: () => void;
  onRemove?: (course: Brief) => void;
}) {
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between border-b p-3">
        <h2 className="font-semibold">{title}</h2>
        {onAdd && (
          <Button size="sm" variant="outline" onClick={onAdd}>
            <Plus /> Add
          </Button>
        )}
      </div>
      {!courses.length ? (
        <EmptyState message={empty} />
      ) : (
        <ul>
          {courses.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 border-b px-3 py-2 text-sm last:border-0">
              <span>
                <Link href={`/academics/courses/${c.id}`} className="text-primary hover:underline">
                  {c.code} {c.title}
                </Link>
                {c.note && <span className="block text-muted-foreground">{c.note}</span>}
              </span>
              {onRemove && (
                <Button variant="ghost" size="icon" aria-label={`Remove ${c.code}`} onClick={() => onRemove(c)}>
                  <Trash2 />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function CourseView({ id }: { id: string }) {
  const qc = useQueryClient();
  const [adding, setAdding] = useState<Relation | null>(null);
  const [confirm, setConfirm] = useState<Confirmation | null>(null);
  const base = `/api/v1/academics/courses/${id}`;
  const query = useQuery({ queryKey: ['course-detail', id], queryFn: () => api<Course>(base) });
  const refresh = () => qc.invalidateQueries({ queryKey: ['course-detail'] });

  const add = useMutation({
    mutationFn: (values: Row) =>
      api(`${base}/${adding}`, { method: 'POST', body: { courseId: values.courseId, note: values.note || undefined } }),
    onSuccess: () => {
      toast.success('Saved');
      setAdding(null);
      refresh();
    },
  });
  const remove = useMutation({
    mutationFn: (path: string) => api(`${base}/${path}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Removed');
      refresh();
    },
    onError: (error: Error) => toast.error(error.message),
    onSettled: () => setConfirm(null),
  });

  if (query.isLoading) return <LoadingState rows={8} />;
  if (query.isError || !query.data) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  const c = query.data;

  const open = (relation: Relation) => {
    add.reset();
    setAdding(relation);
  };
  const askRemove = (relation: Relation, other: Brief) =>
    setConfirm({
      title: `Remove ${other.code}?`,
      description: `The link between ${c.code} and ${other.code} is removed.`,
      confirmLabel: 'Remove',
      destructive: true,
      run: () => remove.mutate(`${relation}/${other.id}`),
    });

  const facts: [string, string | number | null | undefined][] = [
    ['Credit hours', c.credits],
    ['Type', humanize(c.type)],
    ['Level', c.level],
    ['Department', c.departmentInfo?.name],
    ['Category', c.courseCategory?.name],
    ['Status', c.active ? 'Active' : 'Inactive'],
    ['Description', c.description],
  ];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">{c.title}</h1>
        <p className="text-sm text-muted-foreground">{c.code}</p>
      </div>
      <Card className="p-4">
        <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="whitespace-pre-line font-medium">{value ?? '—'}</dd>
            </div>
          ))}
        </dl>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <CourseList
          title="Prerequisites"
          courses={c.prerequisites}
          empty="No prerequisites."
          onAdd={() => open('prerequisites')}
          onRemove={(o) => askRemove('prerequisites', o)}
        />
        <CourseList
          title="Equivalent courses"
          courses={c.equivalents}
          empty="No equivalent courses."
          onAdd={() => open('equivalencies')}
          onRemove={(o) => askRemove('equivalencies', o)}
        />
        <CourseList title="Required by" courses={c.requiredBy} empty="No course requires this one." />
      </div>

      <Card className="overflow-hidden">
        <h2 className="border-b p-3 font-semibold">Used in curricula</h2>
        {!c.curricula.length ? (
          <EmptyState message="Not part of any curriculum." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead>Program</TableHead>
                <TableHead>Version</TableHead>
                <TableHead>Semester</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {c.curricula.map((u) => (
                <TableRow key={u.id}>
                  <TableCell>{u.program}</TableCell>
                  <TableCell>
                    <Link href={`/academics/curricula/${u.id}`} className="text-primary hover:underline">
                      {u.name}
                    </Link>
                  </TableCell>
                  <TableCell>{u.semesterNumber}</TableCell>
                  <TableCell>{u.required ? 'Compulsory' : 'Elective'}</TableCell>
                  <TableCell>{humanize(u.status)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      <FormDialog
        open={adding !== null}
        title={adding === 'equivalencies' ? 'Add equivalent course' : 'Add prerequisite'}
        fields={FIELDS[adding ?? 'prerequisites']}
        record={null}
        pending={add.isPending}
        error={add.isError ? (add.error as Error).message : null}
        onClose={() => setAdding(null)}
        onSubmit={(values) => add.mutate(values)}
      />
      <ConfirmDialog request={confirm} pending={remove.isPending} onClose={() => setConfirm(null)} />
    </div>
  );
}
