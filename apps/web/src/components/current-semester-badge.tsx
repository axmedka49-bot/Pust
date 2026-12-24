'use client';

import { useQuery } from '@tanstack/react-query';
import { CalendarRange } from 'lucide-react';
import { getCurrentSemester } from '@/lib/student-portal-api';

/** Shows the running semester and academic year, e.g. "Semester 1 · 2025/2026". */
export function CurrentSemesterBadge() {
  const { data, isLoading } = useQuery({ queryKey: ['my-current-semester'], queryFn: getCurrentSemester });
  if (isLoading) return null;
  const sem = data?.semester;
  return (
    <div className="inline-flex items-center gap-2 rounded-full border bg-primary/5 px-3 py-1 text-sm">
      <CalendarRange className="h-4 w-4 text-primary" />
      {sem ? (
        <span className="font-medium">
          {sem.name} <span className="text-muted-foreground">· {sem.academicYear.name}</span>
        </span>
      ) : (
        <span className="text-muted-foreground">No active semester</span>
      )}
    </div>
  );
}
