'use client';

import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { entityMeta, humanize, listEntity } from '@/lib/academics';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { EmptyState, ErrorState, LoadingState } from '@/components/data/states';
import { StatTile } from '@/components/data/stat-tile';
import { BatchView } from '@/components/academics/batch/batch-view';
import { CourseView } from '@/components/academics/curriculum/course-view';
import { CurriculumView } from '@/components/academics/curriculum/curriculum-view';

interface Detail {
  title: string;
  subtitle: string;
  stats: { label: string; value: number | string }[];
  facts: { label: string; value: string | null }[];
  tables: { title: string; columns: string[]; rows: { href?: string; cells: (string | number)[] }[] }[];
  levelIds?: string[];
}

const DEGREE = /^(CERTIFICATE|DIPLOMA|BACHELORS|MASTERS|DOCTORATE)$/;
const show = (value: string | number) => (typeof value === 'string' && DEGREE.test(value) ? humanize(value) : value);

function ProgramLevels({ programId, selected }: { programId: string; selected: string[] }) {
  const qc = useQueryClient();
  const [ids, setIds] = useState(selected);
  useEffect(() => setIds(selected), [selected]);
  const levels = useQuery({ queryKey: ['academics', 'academic-levels', 'all'], queryFn: () => listEntity('academic-levels') });
  const save = useMutation({
    mutationFn: () => api(`/api/v1/academics/programs/${programId}/levels`, { method: 'PUT', body: { levelIds: ids } }),
    onSuccess: () => {
      toast.success('Academic levels saved');
      qc.invalidateQueries({ queryKey: ['academic-detail'] });
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const changed = ids.length !== selected.length || ids.some((id) => !selected.includes(id));

  return (
    <Card className="space-y-3 p-4">
      <h2 className="font-semibold">Academic levels</h2>
      {levels.isLoading ? (
        <LoadingState rows={2} />
      ) : levels.isError ? (
        <ErrorState error={levels.error} onRetry={() => levels.refetch()} />
      ) : !levels.data?.data.length ? (
        <EmptyState message="No academic levels are configured." />
      ) : (
        <>
          <div className="flex flex-wrap gap-4">
            {levels.data.data.map((level) => (
              <label key={level.id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-input"
                  checked={ids.includes(level.id)}
                  onChange={(e) =>
                    setIds((c) => (e.target.checked ? [...c, level.id] : c.filter((id) => id !== level.id)))
                  }
                />
                {level.name}
              </label>
            ))}
          </div>
          <Button size="sm" disabled={!changed || save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? 'Saving…' : 'Save levels'}
          </Button>
        </>
      )}
    </Card>
  );
}

export default function AcademicsDetailPage({ params }: { params: Promise<{ entity: string; id: string }> }) {
  const { entity, id } = use(params);
  if (!entityMeta(entity)?.hasDetail) notFound();
  if (entity === 'batches') return <BatchView id={id} />;
  if (entity === 'courses') return <CourseView key={id} id={id} />;
  if (entity === 'curricula') return <CurriculumView key={id} id={id} />;
  return <DetailView entity={entity} id={id} />;
}

function DetailView({ entity, id }: { entity: string; id: string }) {
  const detail = useQuery({
    queryKey: ['academic-detail', entity, id],
    queryFn: () => api<Detail>(`/api/v1/academics/${entity}/${id}`),
  });

  if (detail.isLoading) return <LoadingState rows={8} />;
  if (detail.isError || !detail.data) return <ErrorState error={detail.error} onRetry={() => detail.refetch()} />;
  const data = detail.data;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">{data.title}</h1>
        <p className="text-sm text-muted-foreground">{data.subtitle}</p>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {data.stats.map((s) => (
          <StatTile key={s.label} label={s.label} value={s.value} />
        ))}
      </div>
      <Card className="p-4">
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          {data.facts.map((f) => (
            <div key={f.label}>
              <dt className="text-muted-foreground">{f.label}</dt>
              <dd className="whitespace-pre-line font-medium">{f.value ? show(f.value) : '—'}</dd>
            </div>
          ))}
        </dl>
      </Card>
      {data.levelIds && <ProgramLevels programId={id} selected={data.levelIds} />}
      {data.tables.map((t) => (
        <Card key={t.title} className="overflow-hidden">
          <h2 className="border-b p-3 font-semibold">{t.title}</h2>
          {t.rows.length === 0 ? (
            <EmptyState message={`No ${t.title.toLowerCase()} yet.`} />
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  {t.columns.map((c) => (
                    <TableHead key={c}>{c}</TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {t.rows.map((row, i) => (
                  <TableRow key={i}>
                    {row.cells.map((cell, j) => (
                      <TableCell key={j}>
                        {row.href && j === 1 ? (
                          <Link href={row.href} className="text-primary hover:underline">
                            {show(cell)}
                          </Link>
                        ) : (
                          show(cell)
                        )}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
      ))}
    </div>
  );
}
