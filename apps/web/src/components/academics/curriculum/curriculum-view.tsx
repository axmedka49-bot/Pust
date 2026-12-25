'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { humanize, type Field, type Row } from '@/lib/academics';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog, type Confirmation } from '@/components/data/confirm-dialog';
import { FormDialog } from '@/components/data/form-dialog';
import { ErrorState, LoadingState } from '@/components/data/states';
import { StatTile } from '@/components/data/stat-tile';
import { SemesterTable, type Entry } from './semester-table';

interface Curriculum {
  id: string;
  name: string;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  notes: string | null;
  publishedAt: string | null;
  program: { id: string; name: string; totalSemesters: number; creditRequirement: number };
  effectiveYear: { name: string } | null;
  batches: { id: string; code: string; name: string }[];
  semestersPerYear: number;
  totalCredits: number;
  compulsoryCredits: number;
  courses: Entry[];
}

const ADD_FIELDS: Field[] = [
  { name: 'courseId', label: 'Course', type: 'select', optionsFrom: 'courses', required: true },
  { name: 'required', label: 'Compulsory', type: 'boolean', initial: true },
];
const VERSION_FIELDS: Field[] = [{ name: 'name', label: 'Version name', type: 'text', required: true }];

export function CurriculumView({ id }: { id: string }) {
  const qc = useQueryClient();
  const router = useRouter();
  const [addTo, setAddTo] = useState<number | null>(null);
  const [cloning, setCloning] = useState(false);
  const [confirm, setConfirm] = useState<Confirmation | null>(null);
  const base = `/api/v1/academics/curricula/${id}`;

  const query = useQuery({ queryKey: ['curriculum', id], queryFn: () => api<Curriculum>(base) });
  const refresh = () => {
    for (const key of ['curriculum', 'academics', 'academics-refs', 'academic-detail', 'course-detail']) {
      qc.invalidateQueries({ queryKey: [key] });
    }
  };

  const change = useMutation({
    mutationFn: (t: { path: string; method: 'POST' | 'PATCH' | 'DELETE' | 'PUT'; body?: Row; done?: string }) =>
      api(`${base}/${t.path}`, { method: t.method, body: t.body }),
    onSuccess: (_r, t) => {
      if (t.done) toast.success(t.done);
      refresh();
    },
    onError: (error: Error) => toast.error(error.message),
    onSettled: () => setConfirm(null),
  });

  const add = useMutation({
    mutationFn: (values: Row) =>
      api(`${base}/courses`, {
        method: 'POST',
        body: { courseId: values.courseId, required: values.required, semesterNumber: addTo },
      }),
    onSuccess: () => {
      toast.success('Course added');
      setAddTo(null);
      refresh();
    },
  });

  const clone = useMutation({
    mutationFn: (values: Row) => api<{ id: string }>(`${base}/clone`, { method: 'POST', body: { name: values.name } }),
    onSuccess: (copy) => {
      toast.success('Draft version created');
      setCloning(false);
      refresh();
      router.push(`/academics/curricula/${copy.id}`);
    },
  });

  if (query.isLoading) return <LoadingState rows={8} />;
  if (query.isError || !query.data) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  const c = query.data;
  const draft = c.status === 'DRAFT';
  const semesters = Array.from(
    { length: Math.max(c.program.totalSemesters, ...c.courses.map((e) => e.semesterNumber)) },
    (_, i) => i + 1,
  );

  const ask = (action: 'publish' | 'unpublish' | 'archive') =>
    setConfirm({
      title: `${humanize(action.toUpperCase())} ${c.name}?`,
      description:
        action === 'publish'
          ? 'Once published this version can no longer be edited. Changes need a new version.'
          : action === 'unpublish'
            ? 'This version becomes a draft you can edit. Students of the program who were never given a specific version stop following it until you publish it again.'
            : 'An archived version stays with its students but cannot be given to new batches.',
      confirmLabel: humanize(action.toUpperCase()),
      run: () => change.mutate({ path: action, method: 'POST', done: `Curriculum ${action}d` }),
    });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold">
            {c.name}
            <Badge variant={c.status === 'PUBLISHED' ? 'default' : draft ? 'secondary' : 'outline'}>
              {humanize(c.status)}
            </Badge>
          </h1>
          <p className="text-sm text-muted-foreground">
            <Link href={`/academics/programs/${c.program.id}`} className="text-primary hover:underline">
              {c.program.name}
            </Link>
            {c.effectiveYear && ` · effective ${c.effectiveYear.name}`}
          </p>
          {c.notes && <p className="mt-1 whitespace-pre-line text-sm">{c.notes}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {draft && <Button onClick={() => ask('publish')}>Publish</Button>}
          {c.status === 'PUBLISHED' && c.batches.length === 0 && (
            <Button variant="outline" onClick={() => ask('unpublish')}>
              Unpublish
            </Button>
          )}
          {c.status === 'PUBLISHED' && (
            <Button variant="outline" onClick={() => ask('archive')}>
              Archive
            </Button>
          )}
          <Button
            variant="outline"
            onClick={() => {
              clone.reset();
              setCloning(true);
            }}
          >
            New version from this
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Courses" value={c.courses.length} />
        <StatTile label="Total credits" value={c.totalCredits} />
        <StatTile label="Compulsory credits" value={c.compulsoryCredits} />
        <StatTile label="Program requirement" value={c.program.creditRequirement} />
      </div>

      {c.batches.length > 0 && (
        <Card className="p-4 text-sm">
          <span className="text-muted-foreground">Batches following this version: </span>
          {c.batches.map((b, i) => (
            <span key={b.id}>
              {i > 0 && ', '}
              <Link href={`/academics/batches/${b.id}`} className="text-primary hover:underline">
                {b.name}
              </Link>
            </span>
          ))}
        </Card>
      )}

      {semesters.map((n) => {
        const entries = c.courses.filter((e) => e.semesterNumber === n);
        return (
          <SemesterTable
            key={n}
            number={n}
            year={Math.ceil(n / c.semestersPerYear)}
            semesters={semesters}
            entries={entries}
            editable={draft}
            busy={change.isPending}
            onAdd={() => {
              add.reset();
              setAddTo(n);
            }}
            onChange={(entry, body) => change.mutate({ path: `courses/${entry.id}`, method: 'PATCH', body })}
            onMove={(index, by) => {
              const ids = entries.map((e) => e.id);
              [ids[index], ids[index + by]] = [ids[index + by], ids[index]];
              change.mutate({ path: `semesters/${n}/order`, method: 'PUT', body: { entryIds: ids } });
            }}
            onRemove={(entry) =>
              setConfirm({
                title: `Remove ${entry.course.code}?`,
                description: 'The course is removed from this draft only.',
                confirmLabel: 'Remove',
                destructive: true,
                run: () => change.mutate({ path: `courses/${entry.id}`, method: 'DELETE', done: 'Course removed' }),
              })
            }
          />
        );
      })}

      <FormDialog
        open={addTo !== null}
        title={`Add course to semester ${addTo ?? ''}`}
        fields={ADD_FIELDS}
        record={null}
        pending={add.isPending}
        error={add.isError ? (add.error as Error).message : null}
        onClose={() => setAddTo(null)}
        onSubmit={(values) => add.mutate(values)}
      />
      <FormDialog
        open={cloning}
        title="New curriculum version"
        fields={VERSION_FIELDS}
        record={null}
        pending={clone.isPending}
        error={clone.isError ? (clone.error as Error).message : null}
        onClose={() => setCloning(false)}
        onSubmit={(values) => clone.mutate(values)}
      />
      <ConfirmDialog request={confirm} pending={change.isPending} onClose={() => setConfirm(null)} />
    </div>
  );
}
