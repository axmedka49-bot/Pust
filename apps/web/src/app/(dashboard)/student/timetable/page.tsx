'use client';

import { useQuery } from '@tanstack/react-query';
import { mySchedule, type WeeklySlot } from '@/lib/timetable-api';
import { CurrentSemesterBadge } from '@/components/current-semester-badge';
import { PageHeading } from '@/components/page-heading';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingState } from '@/components/data/states';

function Row({ slot, when }: { slot: WeeklySlot; when: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3 text-sm">
      <div>
        <p className="font-medium">{slot.course ? `${slot.course.code} ${slot.course.title}` : slot.title}</p>
        <p className="text-xs text-muted-foreground">
          {slot.lecturer ? `${slot.lecturer.firstName} ${slot.lecturer.lastName}` : 'Lecturer not set'}
        </p>
      </div>
      <p className="text-right">
        <span className="font-mono text-xs">{when}</span>
        <span className="block text-xs text-muted-foreground">{slot.room?.code ?? 'Room not set'}</span>
      </p>
    </div>
  );
}

export default function StudentTimetablePage() {
  const query = useQuery({ queryKey: ['my-timetable'], queryFn: mySchedule });

  return (
    <div className="space-y-6">
      <PageHeading title="Timetable" description="Your weekly classes." backHref="/student" backLabel="Dashboard" actions={<CurrentSemesterBadge />} />

      {query.isLoading ? (
        <LoadingState />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      ) : !query.data?.weekly.length && !query.data?.upcoming.length ? (
        <Card>
          <EmptyState message="No classes have been scheduled for your courses yet." />
        </Card>
      ) : (
        <>
          {query.data!.weekly.map((day) => (
            <Card key={day.day}>
              <CardHeader>
                <CardTitle className="text-base">{day.label}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {day.slots.map((s) => (
                  <Row key={s.id} slot={s} when={`${s.startTime}–${s.endTime}`} />
                ))}
              </CardContent>
            </Card>
          ))}
          {query.data!.upcoming.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">One-off classes</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {query.data!.upcoming.map((s) => (
                  <Row key={s.id} slot={s} when={`${s.date!.slice(0, 10)} · ${s.startTime}–${s.endTime}`} />
                ))}
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
