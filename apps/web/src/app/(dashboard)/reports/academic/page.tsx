'use client';

import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { toast } from 'sonner';
import { api, download } from '@/lib/api';
import { listAll } from '@/lib/academics';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { EmptyState, ErrorState, LoadingState } from '@/components/data/states';

const REPORTS = [
  { value: 'enrolment', label: 'Semester enrolment', needsSemester: true },
  { value: 'semester-results', label: 'Semester results', needsSemester: true },
  { value: 'course-results', label: 'Course results', needsSemester: true },
  { value: 'carryovers', label: 'Outstanding failed courses', needsSemester: false },
  { value: 'progression', label: 'Progression decisions', needsSemester: true },
  { value: 'batches', label: 'Batch performance', needsSemester: false },
];
/** The screen shows this many; the files hold every row. */
const PREVIEW = 100;

interface ReportTable {
  title: string;
  subtitle: string;
  columns: string[];
  rows: (string | number)[][];
}

const selectCls = 'h-9 w-full rounded-md border border-input bg-background px-3 text-sm';

export default function AcademicReportsPage() {
  const [report, setReport] = useState(REPORTS[0].value);
  const [chosenSemester, setSemester] = useState<string | null>(null);
  const [programId, setProgram] = useState('');
  const [batchId, setBatch] = useState('');

  const semesters = useQuery({ queryKey: ['academics-refs', 'semesters', 'rows'], queryFn: () => listAll('semesters') });
  const programs = useQuery({ queryKey: ['academics-refs', 'programs', 'rows'], queryFn: () => listAll('programs') });
  const batches = useQuery({ queryKey: ['academics-refs', 'batches', 'rows'], queryFn: () => listAll('batches') });

  const { needsSemester } = REPORTS.find((r) => r.value === report)!;
  // Until a choice is made, show the active semester.
  const semesterId = chosenSemester ?? semesters.data?.find((s) => s.status === 'ACTIVE')?.id ?? '';
  const ready = !needsSemester || Boolean(semesterId);
  const params = new URLSearchParams(
    Object.entries({ semesterId: needsSemester ? semesterId : '', programId, batchId }).filter(([, v]) => v),
  ).toString();
  const url = `/api/v1/reports/academic/${report}?${params}`;

  const query = useQuery({
    queryKey: ['academic-report', report, params],
    queryFn: () => api<ReportTable>(url),
    enabled: ready,
  });
  const save = useMutation({
    mutationFn: (format: 'xlsx' | 'pdf') => download(`${url}&format=${format}`, `${report}.${format}`),
    onError: (e: Error) => toast.error(e.message),
  });

  const picker = (label: string, value: string, onChange: (v: string) => void, all: string, options: { id: string; label: string }[]) => (
    <label className="space-y-1 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <select className={selectCls} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{all}</option>
        {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
    </label>
  );
  const table = query.data;
  const empty = !table?.rows.length;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Academic reports</h1>
        <p className="text-sm text-muted-foreground">Only published results are counted.</p>
      </div>

      <Card className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="space-y-1 text-sm">
          <span className="text-muted-foreground">Report</span>
          <select className={selectCls} value={report} onChange={(e) => setReport(e.target.value)}>
            {REPORTS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </select>
        </label>
        {needsSemester &&
          picker('Semester', semesterId, setSemester, 'Select a semester',
            (semesters.data ?? []).map((s) => ({ id: s.id, label: s.name })))}
        {picker('Program', programId, (v) => { setProgram(v); setBatch(''); }, 'All programs',
          (programs.data ?? []).map((p) => ({ id: p.id, label: p.name })))}
        {picker('Batch', batchId, setBatch, 'All batches',
          (batches.data ?? []).filter((b) => !programId || b.programId === programId).map((b) => ({ id: b.id, label: b.code })))}
      </Card>

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" disabled={empty || save.isPending} onClick={() => save.mutate('xlsx')}>
          <Download /> Excel
        </Button>
        <Button variant="outline" disabled={empty || save.isPending} onClick={() => save.mutate('pdf')}>
          <Download /> PDF
        </Button>
        {table && (
          <p className="text-sm text-muted-foreground">
            {table.subtitle} · {table.rows.length} row(s)
            {table.rows.length > PREVIEW && `, first ${PREVIEW} shown`}
          </p>
        )}
      </div>

      <Card className="overflow-x-auto">
        {!ready ? (
          <EmptyState message="Select a semester to run this report." />
        ) : query.isLoading ? (
          <LoadingState />
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => query.refetch()} />
        ) : !table || empty ? (
          <EmptyState message="Nothing to report for this selection." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                {table.columns.map((c) => <TableHead key={c}>{c}</TableHead>)}
              </TableRow>
            </TableHeader>
            <TableBody>
              {table.rows.slice(0, PREVIEW).map((row, i) => (
                <TableRow key={i}>
                  {row.map((cell, j) => <TableCell key={j}>{cell}</TableCell>)}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
