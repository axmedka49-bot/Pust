'use client';

import { useQuery } from '@tanstack/react-query';
import { Scale } from 'lucide-react';
import { detectConflicts } from '@/lib/timetable-api';
import { assetList } from '@/lib/academics';
import { useState } from 'react';
import { PageHeading } from '@/components/page-heading';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';

function typeVariant(t: string) {
  switch (t) {
    case 'LECTURER':
      return 'default' as const;
    case 'ROOM':
      return 'secondary' as const;
    default:
      return 'destructive' as const;
  }
}

function typeLabel(t: string) {
  switch (t) {
    case 'LECTURER':
      return 'Lecturer conflict';
    case 'ROOM':
      return 'Room conflict';
    default:
      return 'Student cohort conflict';
  }
}

export default function TimetableConflictsPage() {
  const [semesterId, setSemesterId] = useState('');
  const semesters = useQuery({ queryKey: ['academics-refs-semesters'], queryFn: () => assetList('semesters') });
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['timetable-conflicts', semesterId],
    queryFn: () => detectConflicts(semesterId || undefined),
  });

  const list = data?.conflicts ?? [];
  const byType = (t: string) => list.filter((c) => c.type === t).length;

  return (
    <div className="space-y-6">
      <PageHeading
        title="Conflicts"
        description="Sessions that overlap a room, a lecturer or a shared student cohort."
        backHref="/timetable"
        backLabel="Timetable"
        actions={
          <select
            value={semesterId}
            onChange={(e) => setSemesterId(e.target.value)}
            className="h-9 w-56 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="">All semesters</option>
            {(semesters.data ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        }
      />

      {isLoading ? (
        <div className="space-y-2">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-14" />
          ))}
        </div>
      ) : isError ? (
        <div className="rounded-md border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {(error as Error).message}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle className="text-2xl">{data?.count ?? 0}</CardTitle>
                <CardDescription>Total conflicts</CardDescription>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-2xl">{byType('ROOM')}</CardTitle>
                <CardDescription>Room double-bookings</CardDescription>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-2xl">{byType('STUDENT')}</CardTitle>
                <CardDescription>Student cohort overlaps</CardDescription>
              </CardHeader>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Scale className="h-5 w-5" /> Report
              </CardTitle>
              <CardDescription>
                {list.length === 0 ? 'No conflicts detected. The schedule is clean.' : `${list.length} issue(s) found.`}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {list.map((c, i) => (
                <div key={i} className="flex items-start justify-between gap-3 rounded-md border px-3 py-2 text-sm">
                  <div>
                    <span className="mr-2 font-medium">{typeLabel(c.type)}</span>
                    <span className="text-muted-foreground">{c.message}</span>
                  </div>
                  <Badge variant={typeVariant(c.type)}>{c.type}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}