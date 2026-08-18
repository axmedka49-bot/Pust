'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, RefreshCw } from 'lucide-react';
import { weeklyView, downloadWeeklyPdf } from '@/lib/timetable-api';
import { TimetableGrid } from '@/components/timetable/weekly-grid';
import { PageHeading } from '@/components/page-heading';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

export default function TimetableWeeklyPage() {
  const [semesterId, setSemesterId] = useState('');
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['timetable-weekly', semesterId],
    queryFn: () => weeklyView(semesterId || undefined),
  });
  const [downloading, setDownloading] = useState(false);

  const doDownload = async () => {
    setDownloading(true);
    try {
      await downloadWeeklyPdf(semesterId || undefined);
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeading
        title="Weekly Timetable"
        description="All scheduled sessions across the week."
        backHref="/timetable"
        backLabel="Timetable"
        actions={
          <div className="flex items-center gap-2">
            <input
              value={semesterId}
              onChange={(e) => setSemesterId(e.target.value)}
              placeholder="Semester ID (optional)"
              className="h-9 w-52 rounded-md border border-input bg-background px-3 text-sm"
            />
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              <RefreshCw className="h-4 w-4" /> Refresh
            </Button>
            <Button size="sm" onClick={doDownload} disabled={downloading}>
              <Download className="h-4 w-4" /> {downloading ? 'Exporting…' : 'Export PDF'}
            </Button>
          </div>
        }
      />

      {isLoading ? (
        <div className="space-y-2">
          {[...Array(8)].map((_, i) => (
            <Skeleton key={i} className="h-10" />
          ))}
        </div>
      ) : data ? (
        <TimetableGrid data={data} />
      ) : (
        <p className="text-sm text-muted-foreground">No data.</p>
      )}

      <div className="text-xs text-muted-foreground">
        Legend: time · course · room. Highlighted sessions follow a weekly (recurring) pattern; one-off dated sessions appear in the calendar view.
      </div>
    </div>
  );
}