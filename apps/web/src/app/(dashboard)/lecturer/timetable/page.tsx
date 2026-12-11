'use client';

import { useQuery } from '@tanstack/react-query';
import { CalendarDays, Clock } from 'lucide-react';
import { getLecturerTimetable, TimetableSlot } from '@/lib/lecturer-api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PageHeading } from '@/components/page-heading';

const DAY_LABELS = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export default function LecturerTimetablePage() {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['lecturer-timetable'],
    queryFn: getLecturerTimetable,
  });

  const weekly = [...(data?.weekly ?? [])].sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime));

  return (
    <div className="space-y-6">
      <PageHeading title="Timetable" description="Your weekly teaching schedule." backHref="/lecturer" backLabel="Dashboard" />

      {isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : isError ? (
        <p className="text-sm text-destructive">Failed to load timetable. {(error as Error).message}</p>
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CalendarDays className="h-5 w-5" /> Weekly schedule
              </CardTitle>
            </CardHeader>
            <CardContent>
              {weekly.length === 0 ? (
                <p className="text-sm text-muted-foreground">No recurring sessions found.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Day</TableHead>
                      <TableHead>Time</TableHead>
                      <TableHead>Course</TableHead>
                      <TableHead>Section</TableHead>
                      <TableHead>Room</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {weekly.map((s) => (
                      <TableRow key={s.id}>
                        <TableCell className="font-medium">{DAY_LABELS[s.dayOfWeek]}</TableCell>
                        <TableCell className="font-mono text-xs">
                          {s.startTime}–{s.endTime}
                        </TableCell>
                        <TableCell>
                          <span className="font-medium">{s.course?.code}</span>
                          <span className="ml-2 text-xs text-muted-foreground">{s.course?.title}</span>
                        </TableCell>
                        <TableCell>{s.section ? `${s.section.batch.code} ${s.section.name}` : 'All'}</TableCell>
                        <TableCell>{s.room?.code ?? '—'}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          {(data?.upcoming?.length ?? 0) > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Clock className="h-5 w-5" /> Upcoming one-off sessions
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {data!.upcoming.map((s) => (
                  <div key={s.id} className="flex items-center justify-between rounded-md border p-3">
                    <div>
                      <p className="text-sm font-medium">{s.course?.title ?? s.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(s.date!).toLocaleDateString()} · {s.startTime}–{s.endTime}
                      </p>
                    </div>
                    <Badge variant="outline">{s.room?.code ?? '—'}</Badge>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}