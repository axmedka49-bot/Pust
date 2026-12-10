'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '@/lib/api';
import { formatDate, humanize } from '@/lib/academics';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { EmptyState, ErrorState, LoadingState } from '@/components/data/states';
import { StatTile } from '@/components/data/stat-tile';

interface Point {
  label: string;
  value: number;
}

interface Dashboard {
  totals: Record<'faculties' | 'departments' | 'programs' | 'courses' | 'academicYears' | 'batches', number>;
  currentYear: string | null;
  currentSemester: string | null;
  studentsByFaculty: Point[];
  studentsByProgram: Point[];
  studentsByBatch: Point[];
  progression: { label: string; enrolled: number; completed: number; withdrawn: number }[];
  performance: Point[];
  events: { id: string; title: string; type: string; startDate: string; endDate: string }[];
  activity: { id: string; action: string; entity: string | null; by: string | null; at: string }[];
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card className="p-4">
      <h2 className="mb-3 font-semibold">{title}</h2>
      {children}
    </Card>
  );
}

/** Single-series magnitude chart: one hue, direct value labels, no legend. */
function Bars({ data, empty }: { data: Point[]; empty: string }) {
  if (!data.some((d) => d.value > 0)) return <EmptyState message={empty} />;
  const max = Math.max(...data.map((d) => d.value));
  return (
    <ul className="max-h-72 space-y-2 overflow-y-auto text-sm">
      {data.map((d) => (
        <li key={d.label} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)_3rem] items-center gap-3">
          <span className="truncate text-muted-foreground" title={d.label}>
            {d.label}
          </span>
          <span aria-hidden>
            <span className="block h-3 rounded-r bg-primary" style={{ width: `${(d.value / max) * 100}%` }} />
          </span>
          <span className="text-right font-medium tabular-nums">{d.value}</span>
        </li>
      ))}
    </ul>
  );
}

const SERIES = [
  { key: 'enrolled', name: 'Enrolled', color: '#2a78d6' },
  { key: 'completed', name: 'Completed', color: '#1baf7a' },
  { key: 'withdrawn', name: 'Withdrawn', color: '#eda100' },
] as const;

function Progression({ data }: { data: Dashboard['progression'] }) {
  if (!data.length) return <EmptyState message="No semester registrations yet." />;
  return (
    <div className="space-y-3">
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={data} barGap={2}>
          <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
          <XAxis dataKey="label" tick={{ fontSize: 12 }} />
          <YAxis allowDecimals={false} tick={{ fontSize: 12 }} width={32} />
          <Tooltip cursor={{ fill: 'hsl(var(--muted))' }} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          {SERIES.map((s) => (
            <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color} maxBarSize={20} radius={[4, 4, 0, 0]} />
          ))}
        </BarChart>
      </ResponsiveContainer>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Semester</TableHead>
            {SERIES.map((s) => (
              <TableHead key={s.key} className="text-right">
                {s.name}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.map((row) => (
            <TableRow key={row.label}>
              <TableCell>{row.label}</TableCell>
              {SERIES.map((s) => (
                <TableCell key={s.key} className="text-right tabular-nums">
                  {row[s.key]}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export default function AcademicDashboardPage() {
  const dashboard = useQuery({
    queryKey: ['academic-dashboard'],
    queryFn: () => api<Dashboard>('/api/v1/academics/dashboard'),
  });

  if (dashboard.isLoading) return <LoadingState rows={8} />;
  if (dashboard.isError || !dashboard.data) {
    return <ErrorState error={dashboard.error} onRetry={() => dashboard.refetch()} />;
  }
  const d = dashboard.data;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Academic dashboard</h1>
        <p className="text-sm text-muted-foreground">
          Current year: <strong>{d.currentYear ?? 'not set'}</strong> · Active semester:{' '}
          <strong>{d.currentSemester ?? 'none'}</strong>
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatTile label="Faculties" value={d.totals.faculties} href="/academics/faculties" />
        <StatTile label="Departments" value={d.totals.departments} href="/academics/departments" />
        <StatTile label="Programs" value={d.totals.programs} href="/academics/programs" />
        <StatTile label="Active courses" value={d.totals.courses} href="/academics/courses" />
        <StatTile label="Academic years" value={d.totals.academicYears} href="/academics/academic-years" />
        <StatTile label="Active batches" value={d.totals.batches} href="/academics/batches" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Students by faculty">
          <Bars data={d.studentsByFaculty} empty="No students are assigned to a faculty yet." />
        </Panel>
        <Panel title="Students by program">
          <Bars data={d.studentsByProgram} empty="No students are assigned to a program yet." />
        </Panel>
        <Panel title="Batch enrollment (oldest intake first)">
          <Bars data={d.studentsByBatch} empty="No students are assigned to a batch yet." />
        </Panel>
        <Panel title="Academic performance (published grades)">
          <Bars data={d.performance} empty="No grades have been published yet." />
        </Panel>
        <Panel title="Semester progression">
          <Progression data={d.progression} />
        </Panel>
        <Panel title="Upcoming events">
          {d.events.length === 0 ? (
            <EmptyState message="No upcoming academic events." />
          ) : (
            <ul className="divide-y text-sm">
              {d.events.map((e) => (
                <li key={e.id} className="flex justify-between gap-3 py-2">
                  <span>
                    <span className="font-medium">{e.title}</span>
                    <span className="block text-muted-foreground">{humanize(e.type)}</span>
                  </span>
                  <span className="shrink-0 text-muted-foreground">{formatDate(e.startDate)}</span>
                </li>
              ))}
            </ul>
          )}
          <Link href="/academics/calendar-events" className="mt-2 inline-block text-sm text-primary hover:underline">
            Manage calendar events
          </Link>
        </Panel>
      </div>

      <Panel title="Recent academic activity">
        {d.activity.length === 0 ? (
          <EmptyState message="Nothing has been recorded yet." />
        ) : (
          <ul className="divide-y text-sm">
            {d.activity.map((a) => (
              <li key={a.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span>
                  {a.action
                    .replace('academic.', '')
                    .replace(/([a-z])([A-Z])/g, '$1 $2')
                    .replace(/\./g, ' · ')
                    .toLowerCase()}
                </span>
                <span className="text-muted-foreground">
                  {a.by ?? 'System'} · {new Date(a.at).toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
