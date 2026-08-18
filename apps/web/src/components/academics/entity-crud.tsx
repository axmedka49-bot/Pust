'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Pencil, Trash2, RefreshCw } from 'lucide-react';
import { api } from '@/lib/api';
import {
  listEntity,
  createEntity,
  updateEntity,
  deleteEntity,
  assetList,
  entityMeta,
  type CrudField,
} from '@/lib/academics';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PageHeading } from '@/components/page-heading';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

function formatValue(v: unknown): string {
  if (v === null || v === undefined) return '—';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (typeof v === 'object') return '';
  return String(v);
}

function LecturerSelect({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { data, isLoading } = useQuery({
    queryKey: ['lecturers-select'],
    queryFn: async () => {
      const res = await api<{ data: { id: string; firstName: string; lastName: string; email: string }[] }>(
        '/api/v1/timetable/lecturers',
      );
      return res.data;
    },
  });
  const lecturers = data ?? [];
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      disabled={isLoading}
      className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm disabled:opacity-50"
    >
      <option value="">Select lecturer…</option>
      {lecturers.map((l) => {
        const name = `${l.firstName} ${l.lastName}`;
        return (
          <option key={l.id} value={name}>
            {name}
          </option>
        );
      })}
    </select>
  );
}

export function EntityCrud({
  entity,
  allowCreate = true,
  filterPanel,
  filterFn,
  backHref,
  backLabel,
}: {
  entity: string;
  allowCreate?: boolean;
  filterPanel?: ReactNode;
  filterFn?: (rows: Record<string, unknown>[]) => Record<string, unknown>[];
  backHref?: string;
  backLabel?: string;
}) {
  const meta = entityMeta(entity);
  const qc = useQueryClient();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Record<string, unknown>>({});

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['academics', entity],
    queryFn: () => listEntity(entity),
  });

  const refs = useQuery({
    queryKey: ['academics-refs', entity],
    queryFn: async () => {
      const sourceFroms = [...new Set((meta?.fields ?? []).map((f) => f.optionsFrom).filter(Boolean) as string[])];
      const entries = await Promise.all(sourceFroms.map(async (p) => [p, await assetList(p)] as const));
      return Object.fromEntries(entries) as Record<string, { id: string; label: string }[]>;
    },
    enabled: !!meta,
  });

  const save = useMutation({
    mutationFn: async (payload: Record<string, unknown>) => {
      if (editingId) return updateEntity(entity, editingId, payload);
      return createEntity(entity, payload);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['academics', entity] });
      setForm({});
      setEditingId(null);
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteEntity(entity, id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['academics', entity] }),
  });

  const columns = useMemo(() => (meta?.fields ?? []).map((f) => f.name), [meta]);

  const rows = useMemo(() => {
    const source = data?.data ?? [];
    return filterFn ? filterFn(source) : source;
  }, [data, filterFn]);

  const startEdit = (row: Record<string, unknown>) => {
    const next: Record<string, unknown> = {};
    for (const f of meta?.fields ?? []) next[f.name] = row[f.name] ?? (f.type === 'boolean' ? false : '');
    setForm(next);
    setEditingId(row.id as string);
  };

  if (!meta) {
    return <p className="text-sm text-destructive">Unknown academic resource: {entity}</p>;
  }

  const renderInput = (f: CrudField) => {
    const val = form[f.name];
    const base = {
      id: f.name,
      name: f.name,
      value: (val === undefined || val === null ? '' : val) as string,
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
        setForm((p) => ({ ...p, [f.name]: e.target.value })),
    };
    if (entity === 'courses' && f.name === 'lecturer') {
      return (
        <LecturerSelect
          value={String(val ?? '')}
          onChange={(v) => setForm((p) => ({ ...p, [f.name]: v }))}
        />
      );
    }
    if (f.type === 'boolean') {
      return (
        <input
          id={f.name}
          name={f.name}
          type="checkbox"
          checked={Boolean(base.value)}
          onChange={(e) => setForm((p) => ({ ...p, [f.name]: e.target.checked }))}
          className="h-4 w-4 rounded border-input"
        />
      );
    }
    if (f.type === 'select') {
      const staticOptions = f.options ?? [];
      const options = (refs.data?.[f.optionsFrom ?? ''] ?? []) as { id: string; label: string }[];
      return (
        <select {...base} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm">
          <option value="">Select…</option>
          {staticOptions.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
          {options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
      );
    }
    return <Input {...base} type={f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text'} />;
  };

  const showForm = allowCreate || editingId;

  return (
    <div className="space-y-6">
      <PageHeading
        title={meta.title}
        description={`Manage academic ${meta.title.toLowerCase()}.`}
        backHref={backHref ?? '/academics'}
        backLabel={backLabel ?? 'Academic Admin'}
        actions={
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={isFetching ? 'animate-spin' : ''} /> Refresh
          </Button>
        }
      />

      {showForm && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              {editingId ? <Pencil className="h-5 w-5" /> : <Plus className="h-5 w-5" />}{' '}
              {editingId ? 'Edit record' : 'Add new'}
            </CardTitle>
            <CardDescription>Fill the fields below to {editingId ? 'update' : 'create'} a record.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {meta.fields.map((f) => (
                <div key={f.name} className="space-y-1.5">
                  <Label htmlFor={f.name}>
                    {f.label} {f.required ? <span className="text-destructive">*</span> : null}
                  </Label>
                  {renderInput(f)}
                </div>
              ))}
            </div>
            <div className="mt-5 flex items-center gap-2">
              <Button size="sm" onClick={() => save.mutate(form)} disabled={save.isPending}>
                {editingId ? 'Save changes' : 'Create'}
              </Button>
              {editingId ? (
                <Button size="sm" variant="ghost" onClick={() => { setEditingId(null); setForm({}); }}>
                  Cancel
                </Button>
              ) : null}
              {save.isError ? <span className="text-sm text-destructive">{(save.error as Error).message}</span> : null}
            </div>
          </CardContent>
        </Card>
      )}

      {filterPanel && (
        <Card>
          <CardHeader>
            <CardTitle>Filters</CardTitle>
            <CardDescription>Narrow the records below.</CardDescription>
          </CardHeader>
          <CardContent>{filterPanel}</CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Records</CardTitle>
          <CardDescription>{isLoading ? 'Loading…' : `${rows.length} records`}</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-10" />
              ))}
            </div>
          ) : isError ? (
            <p className="text-sm text-destructive">Failed to load. {(error as Error).message}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  {columns.map((c) => (
                    <TableHead key={c}>{c}</TableHead>
                  ))}
                  <TableHead className="w-24">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id as string}>
                    {columns.map((c) => (
                      <TableCell key={c}>{formatValue(row[c])}</TableCell>
                    ))}
                    <TableCell>
                      <div className="flex gap-1">
                        <Button variant="ghost" size="sm" onClick={() => startEdit(row)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => remove.mutate(row.id as string)} disabled={remove.isPending}>
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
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
