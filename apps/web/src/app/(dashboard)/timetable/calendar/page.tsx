'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { calendarView, type CalendarEvent } from '@/lib/timetable-api';
import { PageHeading } from '@/components/page-heading';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

const DAY_HEADERS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function SlotChip({ s }: { s: CalendarEvent }) {
  return (
    <div className="truncate rounded bg-primary/10 px-1 py-0.5 text-[10px] leading-tight text-primary">
      {s.startTime} {s.title}
      {s.section ? ` · ${s.section}` : ''}
      {s.room ? ` · ${s.room}` : ''}
    </div>
  );
}

export default function TimetableCalendarPage() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);

  const { data, isLoading } = useQuery({
    queryKey: ['timetable-calendar', year, month],
    queryFn: () => calendarView(year, month),
  });

  const shift = (delta: number) => {
    let m = month + delta;
    let y = year;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    setMonth(m);
    setYear(y);
  };

  return (
    <div className="space-y-6">
      <PageHeading
        title="Calendar"
        description="Month view of recurring and one-off sessions."
        backHref="/timetable"
        backLabel="Timetable"
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => shift(-1)}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="min-w-40 text-center text-sm font-medium">
              {MONTHS[month - 1]} {year}
            </span>
            <Button variant="outline" size="sm" onClick={() => shift(1)}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        }
      />

      {isLoading ? (
        <div className="space-y-2">
          {[...Array(12)].map((_, i) => (
            <Skeleton key={i} className="h-8" />
          ))}
        </div>
      ) : data ? (
        <div className="space-y-4">
          {data.weeks.map((week, wi) => (
            <div key={wi} className="rounded-lg border">
              <div className="grid grid-cols-7 border-b bg-muted/50">
                {DAY_HEADERS.map((d) => (
                  <div key={d} className="px-2 py-1.5 text-center text-xs font-medium text-muted-foreground">
                    {d}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7">
                {week.days.map((day, di) => (
                  <div
                    key={di}
                    className={`min-h-24 border-r border-b px-1.5 pb-1 pt-0.5 last:border-r-0 ${
                      day.inMonth ? 'bg-background' : 'bg-muted/20'
                    }`}
                  >
                    <div className={`text-right text-xs font-medium ${day.inMonth ? '' : 'text-muted-foreground'}`}>
                      {Number(day.date.slice(8, 10))}
                    </div>
                    <div className="space-y-0.5">
                      {day.slots.map((s) => (
                        <SlotChip key={s.id} s={s} />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">No data.</p>
      )}
    </div>
  );
}