'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, ArrowUpDown, Eye, MoreHorizontal, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import {
  assetList,
  createEntity,
  deleteEntity,
  entityMeta,
  humanize,
  listEntity,
  updateEntity,
  type Filter,
  type Row,
  type RowAction,
} from '@/lib/academics';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ConfirmDialog, type Confirmation } from './confirm-dialog';
import { FormDialog } from './form-dialog';
import { EmptyState, ErrorState, LoadingState } from './states';

const PAGE_SIZE = 20;

function FilterSelect({ filter, value, onChange }: { filter: Filter; value: string; onChange: (v: string) => void }) {
  const remote = useQuery({
    queryKey: ['academics-refs', filter.optionsFrom],
    queryFn: () => assetList(filter.optionsFrom!),
    enabled: Boolean(filter.optionsFrom),
  });
  const options =
    remote.data ??
    (filter.options ?? []).map((o) => ({
      id: o,
      label: o === 'true' ? 'Active' : o === 'false' ? 'Inactive' : humanize(o),
    }));
  return (
    <select
      aria-label={filter.label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-9 max-w-56 rounded-md border border-input bg-background px-3 text-sm"
    >
      <option value="">{filter.label}: all</option>
      {options.map((o) => (
        <option key={o.id} value={o.id}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

const badgeVariant = (value: string) =>
  ['Active', 'Current'].includes(value) ? 'default' : ['Inactive', 'Closed'].includes(value) ? 'outline' : 'secondary';

/** List, search, filter, sort, page, create, edit, delete and lifecycle actions for one resource. */
export function ResourcePage({ entity }: { entity: string }) {
  const meta = entityMeta(entity)!;
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [sort, setSort] = useState<{ sort: string; order: 'asc' | 'desc' } | null>(null);
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<{ record: Row | null } | null>(null);
  const [confirm, setConfirm] = useState<Confirmation | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setTerm(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const list = useQuery({
    queryKey: ['academics', entity, term, filters, sort, page],
    queryFn: () => listEntity(entity, { ...filters, ...sort, search: term, page, limit: PAGE_SIZE }),
    placeholderData: keepPreviousData,
  });

  const rows = list.data?.data ?? [];
  const total = list.data?.meta.total ?? 0;
  const totalPages = Math.max(list.data?.meta.totalPages ?? 1, 1);

  // Deleting the last row of a page would otherwise leave an empty page.
  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['academics'] });
    qc.invalidateQueries({ queryKey: ['academics-refs'] });
    qc.invalidateQueries({ queryKey: ['academic-dashboard'] });
  };

  const save = useMutation({
    mutationFn: (values: Row) =>
      editing?.record ? updateEntity(entity, editing.record.id, values) : createEntity(entity, values),
    onSuccess: () => {
      toast.success(`${meta.singular} saved`);
      setEditing(null);
      refresh();
    },
  });

  const act = useMutation({
    mutationFn: (task: { run: () => Promise<unknown>; done: string }) => task.run(),
    onSuccess: (_result, task) => {
      toast.success(task.done);
      refresh();
    },
    onError: (error: Error) => toast.error(error.message),
    onSettled: () => setConfirm(null),
  });

  const askDelete = (row: Row) =>
    setConfirm({
      title: `Delete ${meta.singular.toLowerCase()}?`,
      description: 'This cannot be undone. Records that other data depends on cannot be deleted.',
      confirmLabel: 'Delete',
      destructive: true,
      run: () => act.mutate({ run: () => deleteEntity(entity, row.id), done: `${meta.singular} deleted` }),
    });

  const askAction = (row: Row, action: RowAction) =>
    setConfirm({
      title: `${action.label}: ${row.name ?? row.title}?`,
      description: action.effect,
      confirmLabel: action.label,
      run: () =>
        act.mutate({
          run: () => api(`/api/v1${action.path(row)}`, { method: 'POST' }),
          done: `${action.label} completed`,
        }),
    });

  const openForm = (record: Row | null) => {
    save.reset();
    setEditing({ record });
  };

  const toggleSort = (column: string) =>
    setSort((s) => ({ sort: column, order: s?.sort === column && s.order === 'asc' ? 'desc' : 'asc' }));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">{meta.title}</h1>
          <p className="text-sm text-muted-foreground">{meta.description}</p>
        </div>
        <Button onClick={() => openForm(null)}>
          <Plus /> New {meta.singular.toLowerCase()}
        </Button>
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b p-3">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label="Search"
              placeholder="Search…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          {meta.filters?.map((f) => (
            <FilterSelect
              key={f.name}
              filter={f}
              value={filters[f.name] ?? ''}
              onChange={(v) => {
                setFilters((current) => ({ ...current, [f.name]: v }));
                setPage(1);
              }}
            />
          ))}
        </div>

        {list.isLoading ? (
          <LoadingState />
        ) : list.isError ? (
          <ErrorState error={list.error} onRetry={() => list.refetch()} />
        ) : rows.length === 0 ? (
          <EmptyState
            message={
              term || Object.values(filters).some(Boolean)
                ? 'No records match your search or filters.'
                : `No ${meta.title.toLowerCase()} yet.`
            }
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                {meta.columns.map((c) => (
                  <TableHead
                    key={c.label}
                    className="whitespace-nowrap"
                    aria-sort={sort && sort.sort === c.sort ? (sort.order === 'asc' ? 'ascending' : 'descending') : undefined}
                  >
                    {c.sort ? (
                      <button className="inline-flex items-center gap-1" onClick={() => toggleSort(c.sort!)}>
                        {c.label}
                        {sort?.sort !== c.sort ? (
                          <ArrowUpDown className="h-3 w-3 opacity-50" />
                        ) : sort.order === 'asc' ? (
                          <ArrowUp className="h-3 w-3" />
                        ) : (
                          <ArrowDown className="h-3 w-3" />
                        )}
                      </button>
                    ) : (
                      c.label
                    )}
                  </TableHead>
                ))}
                <TableHead className="w-12">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.id}>
                  {meta.columns.map((c) => {
                    const value = c.value(row);
                    const text = value === null || value === undefined || value === '' ? '—' : value;
                    return (
                      <TableCell key={c.label}>
                        {c.badge ? <Badge variant={badgeVariant(String(text))}>{text}</Badge> : text}
                      </TableCell>
                    );
                  })}
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" aria-label={`Actions for ${row.name ?? row.title ?? 'record'}`}>
                          <MoreHorizontal />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {meta.hasDetail && (
                          <DropdownMenuItem asChild>
                            <Link href={`/academics/${entity}/${row.id}`}>
                              <Eye /> View details
                            </Link>
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem onSelect={() => openForm(row)}>
                          <Pencil /> Edit
                        </DropdownMenuItem>
                        {meta.actions
                          ?.filter((a) => a.show(row))
                          .map((a) => (
                            <DropdownMenuItem key={a.label} onSelect={() => askAction(row, a)}>
                              {a.label}
                            </DropdownMenuItem>
                          ))}
                        <DropdownMenuItem onSelect={() => askDelete(row)} className="text-destructive focus:text-destructive">
                          <Trash2 /> Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}

        <div className="flex items-center justify-between border-t p-3 text-sm text-muted-foreground">
          <span>{total} records</span>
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
      </Card>

      <FormDialog
        open={Boolean(editing)}
        title={`${editing?.record ? 'Edit' : 'New'} ${meta.singular.toLowerCase()}`}
        fields={meta.fields}
        record={editing?.record ?? null}
        pending={save.isPending}
        error={save.isError ? (save.error as Error).message : null}
        onClose={() => setEditing(null)}
        onSubmit={(values) => save.mutate(values)}
      />
      <ConfirmDialog request={confirm} pending={act.isPending} onClose={() => setConfirm(null)} />
    </div>
  );
}
