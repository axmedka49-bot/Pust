'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Wand2 } from 'lucide-react';
import { autoSchedule, listRooms, listLecturers, type AutoScheduleResult } from '@/lib/timetable-api';
import { assetList } from '@/lib/academics';
import { PageHeading } from '@/components/page-heading';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';

export default function TimetableSchedulingPage() {
  const qc = useQueryClient();
  const semesters = useQuery({ queryKey: ['academics-refs-semesters'], queryFn: () => assetList('semesters') });
  const courses = useQuery({ queryKey: ['academics-refs-courses'], queryFn: () => assetList('courses') });
  const rooms = useQuery({ queryKey: ['timetable-room-list'], queryFn: listRooms });
  const lecturers = useQuery({ queryKey: ['timetable-lecturers'], queryFn: listLecturers });

  const [semesterId, setSemesterId] = useState('');
  const [courseIds, setCourseIds] = useState<string[]>([]);
  const [roomIds, setRoomIds] = useState<string[]>([]);
  const [sessionsPerCourse, setSessionsPerCourse] = useState(1);
  const [result, setResult] = useState<AutoScheduleResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = useMutation({
    mutationFn: () =>
      autoSchedule({
        semesterId,
        courseIds: courseIds.length ? courseIds : undefined,
        roomIds: roomIds.length ? roomIds : undefined,
        sessionsPerCourse,
      }),
    onSuccess: (r) => {
      setResult(r);
      setError(null);
      qc.invalidateQueries({ queryKey: ['timetable-slots'] });
      qc.invalidateQueries({ queryKey: ['timetable-weekly'] });
    },
    onError: (e) => setError((e as Error).message),
  });

  const toggle = (v: string, arr: string[], set: (x: string[]) => void) => {
    set(arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  };

  return (
    <div className="space-y-6">
      <PageHeading
        title="Scheduling"
        description="Automatically place courses into free rooms and times, respecting lecturer availability and student cohort overlaps."
        backHref="/timetable"
        backLabel="Timetable"
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Wand2 className="h-5 w-5" /> Auto-schedule
          </CardTitle>
          <CardDescription>
            {lecturers.isLoading ? 'Loading lecturers…' : `${lecturers.data?.data.length ?? 0} lecturer(s). Courses use their assigned lecturer.`}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Semester</Label>
              <select value={semesterId} onChange={(e) => setSemesterId(e.target.value)} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm">
                <option value="">Select semester…</option>
                {(semesters.data ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Sessions per course</Label>
              <input
                type="number"
                min={1}
                max={5}
                value={sessionsPerCourse}
                onChange={(e) => setSessionsPerCourse(Number(e.target.value))}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              />
            </div>
            <div className="flex items-end">
              <Button onClick={() => run.mutate()} disabled={run.isPending || !semesterId}>
                {run.isPending ? 'Scheduling…' : 'Run schedule'}
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="space-y-2">
              <Label>Courses (empty = those registered or assigned this semester)</Label>
              {courses.isLoading ? (
                <Skeleton className="h-32" />
              ) : (
                <div className="grid max-h-48 grid-cols-2 gap-1 overflow-y-auto rounded-md border p-2">
                  {(courses.data ?? []).map((c) => (
                    <label key={c.id} className="flex items-center gap-2 rounded px-2 py-1 text-sm hover:bg-muted">
                      <input type="checkbox" checked={courseIds.includes(c.id)} onChange={() => toggle(c.id, courseIds, setCourseIds)} />
                      {c.label}
                    </label>
                  ))}
                </div>
              )}
            </div>
            <div className="space-y-2">
              <Label>Rooms (empty = all active rooms)</Label>
              {rooms.isLoading ? (
                <Skeleton className="h-32" />
              ) : (
                <div className="grid max-h-48 grid-cols-2 gap-1 overflow-y-auto rounded-md border p-2">
                  {(rooms.data?.data ?? []).map((r) => (
                    <label key={r.id} className="flex items-center gap-2 rounded px-2 py-1 text-sm hover:bg-muted">
                      <input type="checkbox" checked={roomIds.includes(r.id)} onChange={() => toggle(r.id, roomIds, setRoomIds)} />
                      {r.code} ({r.capacity})
                    </label>
                  ))}
                </div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {error ? <div className="rounded-md border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</div> : null}

      {result ? (
        <Card>
          <CardHeader>
            <CardTitle>Result — {result.semester.name}</CardTitle>
            <CardDescription>
              {result.createdCount} session(s) created, {result.unresolved.length} course(s) unresolved.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {result.created.length > 0 ? (
              <div className="space-y-2">
                {result.created.map((c) => (
                  <div key={c.id} className="flex items-center justify-between rounded-md border px-3 py-2 text-sm">
                    <div className="font-medium">{c.course}</div>
                    <div className="text-muted-foreground">
                      {c.day} {c.start}–{c.end} · {c.room}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No sessions were placed.</p>
            )}
            {result.unresolved.length > 0 ? (
              <div>
                <Label>Unresolved</Label>
                <ul className="mt-1 space-y-1">
                  {result.unresolved.map((u) => (
                    <li key={u.courseId} className="text-sm text-muted-foreground">
                      {u.code} — {u.reason}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}