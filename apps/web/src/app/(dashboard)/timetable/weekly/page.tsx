'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { toast } from 'sonner';
import { downloadWeeklyPdf, timetableOptions, weeklyView, type TimetableOptions } from '@/lib/timetable-api';
import { TimetableGrid } from '@/components/timetable/weekly-grid';
import { PageHeading } from '@/components/page-heading';
import { Button } from '@/components/ui/button';
import { ErrorState, LoadingState } from '@/components/data/states';

const selectCls = 'h-9 w-full rounded-md border border-input bg-background px-3 text-sm sm:w-56';

const VIEWS = [
  { key: '', label: 'Whole timetable' },
  { key: 'sectionId', label: 'By class' },
  { key: 'lecturerId', label: 'By lecturer' },
  { key: 'roomId', label: 'By room' },
  { key: 'programId', label: 'By program' },
];

function choices(options: TimetableOptions | undefined, view: string) {
  if (!options) return [];
  if (view === 'sectionId') return options.sections.map((s) => ({ id: s.id, label: `${s.batch.code} ${s.name} · ${s.semester?.name ?? ''}` }));
  if (view === 'lecturerId') return options.lecturers.map((l) => ({ id: l.id, label: `${l.firstName} ${l.lastName}` }));
  if (view === 'roomId') return options.rooms.map((r) => ({ id: r.id, label: `${r.code} ${r.name}` }));
  return options.programs.map((p) => ({ id: p.id, label: p.name }));
}

export default function TimetableWeeklyPage() {
  const options = useQuery({ queryKey: ['timetable-options'], queryFn: timetableOptions });
  const [semester, setSemester] = useState<string | null>(null);
  const [view, setView] = useState('');
  const [target, setTarget] = useState('');
  const [downloading, setDownloading] = useState(false);

  // Until a choice is made, show the newest semester that is still running.
  const semesterId =
    semester ?? options.data?.semesters.find((s) => s.status !== 'COMPLETED' && s.status !== 'CLOSED')?.id ?? '';
  const waiting = Boolean(view) && !target;
  const filters = { semesterId, ...(view && { [view]: target }) };
  const weekly = useQuery({
    queryKey: ['timetable-weekly', filters],
    queryFn: () => weeklyView(filters),
    enabled: !options.isLoading && !waiting,
  });

  const download = async () => {
    setDownloading(true);
    try {
      await downloadWeeklyPdf(filters);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeading
        title="Weekly timetable"
        description="Classes by semester, class group, lecturer, room or program."
        backHref="/timetable"
        backLabel="Timetable"
        actions={
          <Button size="sm" onClick={download} disabled={downloading || waiting}>
            <Download className="h-4 w-4" /> {downloading ? 'Exporting…' : 'Export PDF'}
          </Button>
        }
      />

      <div className="flex flex-wrap gap-2">
        <select aria-label="Semester" className={selectCls} value={semesterId} onChange={(e) => setSemester(e.target.value)}>
          <option value="">All semesters</option>
          {options.data?.semesters.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <select aria-label="View" className={selectCls} value={view}
          onChange={(e) => { setView(e.target.value); setTarget(''); }}>
          {VIEWS.map((v) => <option key={v.key} value={v.key}>{v.label}</option>)}
        </select>
        {view && (
          <select aria-label="Show" className={selectCls} value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="">Select…</option>
            {choices(options.data, view).map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        )}
      </div>

      {waiting ? (
        <p className="text-sm text-muted-foreground">Choose what to show.</p>
      ) : weekly.isError ? (
        <ErrorState error={weekly.error} onRetry={() => weekly.refetch()} />
      ) : !weekly.data ? (
        <LoadingState rows={8} />
      ) : (
        <TimetableGrid data={weekly.data} />
      )}
    </div>
  );
}
