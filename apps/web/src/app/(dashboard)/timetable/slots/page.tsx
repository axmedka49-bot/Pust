'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ListChecks, Plus, Trash2, AlertTriangle } from 'lucide-react';
import { listSlots, createSlot, deleteSlot, listLecturers, listRooms, type SlotStats } from '@/lib/timetable-api';
import { assetList } from '@/lib/academics';
import { PageHeading } from '@/components/page-heading';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export default function TimetableSlotsPage() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['timetable-slots'], queryFn: () => listSlots() });
  const courses = useQuery({ queryKey: ['academics-refs-courses'], queryFn: () => assetList('courses') });
  const semesters = useQuery({ queryKey: ['academics-refs-semesters'], queryFn: () => assetList('semesters') });
  const rooms = useQuery({ queryKey: ['timetable-room-list'], queryFn: listRooms });
  const lecturers = useQuery({ queryKey: ['timetable-lecturers'], queryFn: listLecturers });

  const [f, setF] = useState<Record<string, string>>({ dayOfWeek: '1', startTime: '09:00', endTime: '10:30' });
  const [feedback, setFeedback] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: () =>
      createSlot({
        semesterId: f.semesterId || undefined,
        courseId: f.courseId || undefined,
        roomId: f.roomId || undefined,
        lecturerId: f.lecturerId || undefined,
        dayOfWeek: Number(f.dayOfWeek),
        startTime: f.startTime,
        endTime: f.endTime,
        title: f.title || undefined,
      }),
    onSuccess: (r: unknown) => {
      const created = r as { id: string };
      if (!created?.id) {
        setFeedback('Slot could not be created.');
        return;
      }
      setFeedback('Slot created.');
      setF({ dayOfWeek: '1', startTime: '09:00', endTime: '10:30' });
      qc.invalidateQueries({ queryKey: ['timetable-slots'] });
    },
    onError: (e) => setFeedback((e as Error).message),
  });

  const remove = useMutation({
    mutationFn: deleteSlot,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['timetable-slots'] }),
    onError: (e) => setFeedback((e as Error).message),
  });

  return (
    <div className="space-y-6">
      <PageHeading
        title="Slots"
        description="Every scheduled session. New slots are validated against room, lecturer and cohort conflicts."
        backHref="/timetable"
        backLabel="Timetable"
      />

      {feedback ? <div className="rounded-md border border-primary/40 bg-primary/5 px-4 py-3 text-sm text-primary">{feedback}</div> : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Plus className="h-5 w-5" /> New slot
          </CardTitle>
          <CardDescription>Book a course session into a room and time.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <Label>Course</Label>
              <select value={f.courseId ?? ''} onChange={(e) => setF((p) => ({ ...p, courseId: e.target.value }))} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm">
                <option value="">Select course…</option>
                {(courses.data ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Room</Label>
              <select value={f.roomId ?? ''} onChange={(e) => setF((p) => ({ ...p, roomId: e.target.value }))} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm">
                <option value="">Select room…</option>
                {(rooms.data?.data ?? []).map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.code} — {r.name ?? r.type}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Lecturer</Label>
              <select value={f.lecturerId ?? ''} onChange={(e) => setF((p) => ({ ...p, lecturerId: e.target.value }))} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm">
                <option value="">Select lecturer…</option>
                {(lecturers.data?.data ?? []).map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.firstName} {l.lastName}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Day</Label>
              <select value={f.dayOfWeek ?? '1'} onChange={(e) => setF((p) => ({ ...p, dayOfWeek: e.target.value }))} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm">
                {DAYS.map((d, i) => (
                  <option key={i + 1} value={i + 1}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Start (HH:MM)</Label>
              <Input value={f.startTime ?? ''} onChange={(e) => setF((p) => ({ ...p, startTime: e.target.value }))} placeholder="09:00" />
            </div>
            <div className="space-y-1.5">
              <Label>End (HH:MM)</Label>
              <Input value={f.endTime ?? ''} onChange={(e) => setF((p) => ({ ...p, endTime: e.target.value }))} placeholder="10:30" />
            </div>
            <div className="space-y-1.5">
              <Label>Semester</Label>
              <select value={f.semesterId ?? ''} onChange={(e) => setF((p) => ({ ...p, semesterId: e.target.value }))} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm">
                <option value="">Select semester…</option>
                {(semesters.data ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Title (optional)</Label>
              <Input value={f.title ?? ''} onChange={(e) => setF((p) => ({ ...p, title: e.target.value }))} placeholder="Tutorial" />
            </div>
            <div className="flex items-end">
              <Button onClick={() => create.mutate()} disabled={create.isPending}>
                {create.isPending ? 'Saving…' : 'Create slot'}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ListChecks className="h-5 w-5" /> Slots
          </CardTitle>
          <CardDescription>{isLoading ? 'Loading…' : `${data?.meta.total ?? 0} slots`}</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              {[...Array(6)].map((_, i) => (
                <Skeleton key={i} className="h-12" />
              ))}
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Time</TableHead>
                  <TableHead>Course</TableHead>
                  <TableHead>Room</TableHead>
                  <TableHead>Lecturer</TableHead>
                  <TableHead>Semester</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(data?.data ?? []).map((s) => (
                  <TableRow key={s.id}>
                    <TableCell>
                      <div className="font-medium">{DAYS[s.dayOfWeek - 1]}</div>
                      <div className="font-mono text-xs text-muted-foreground">
                        {s.startTime}–{s.endTime}
                      </div>
                    </TableCell>
                    <TableCell>
                      {s.course ? (
                        <div>
                          <div className="font-medium">{s.course.code}</div>
                          <div className="text-xs text-muted-foreground">{s.course.title}</div>
                        </div>
                      ) : (
                        s.title ?? '—'
                      )}
                    </TableCell>
                    <TableCell>{s.room?.code ?? '—'}</TableCell>
                    <TableCell>
                      {s.lecturer ? `${s.lecturer.firstName} ${s.lecturer.lastName}` : '—'}
                    </TableCell>
                    <TableCell>{s.semester?.name ?? '—'}</TableCell>
                    <TableCell>
                      {s.date ? <Badge variant="outline">One-off</Badge> : <Badge>Weekly</Badge>}
                    </TableCell>
                    <TableCell>
                      <Button variant="ghost" size="sm" className="text-destructive" onClick={() => remove.mutate(s.id)} disabled={remove.isPending}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <div className="flex items-start gap-2 rounded-md border border-dashed px-4 py-3 text-xs text-muted-foreground">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
        Slots that would double-book a room, a lecturer or a shared student cohort are rejected on save. Use the Conflicts screen to scan existing data.
      </div>
    </div>
  );
}