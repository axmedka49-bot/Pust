'use client';

import { useState, type ReactNode } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Settings2, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  createSlot,
  deleteSlot,
  listSlots,
  timetableOptions,
  updateSlot,
  type TimetableOptions,
  type WeeklySlot,
} from '@/lib/timetable-api';
import { PageHeading } from '@/components/page-heading';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ConfirmDialog, type Confirmation } from '@/components/data/confirm-dialog';
import { EmptyState, ErrorState, LoadingState } from '@/components/data/states';
import { RulesDialog } from '@/components/timetable/rules-dialog';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const selectCls = 'h-9 w-full rounded-md border border-input bg-background px-3 text-sm';

const BLANK = {
  semesterId: '',
  courseId: '',
  sectionId: '',
  roomId: '',
  lecturerId: '',
  dayOfWeek: '1',
  startTime: '08:00',
  endTime: '09:30',
  date: '',
  title: '',
};
type Form = typeof BLANK;

const toForm = (s: WeeklySlot): Form => ({
  semesterId: s.semesterId ?? '',
  courseId: s.courseId ?? '',
  sectionId: s.sectionId ?? '',
  roomId: s.roomId ?? '',
  lecturerId: s.lecturerId ?? '',
  dayOfWeek: String(s.dayOfWeek),
  startTime: s.startTime,
  endTime: s.endTime,
  date: s.date?.slice(0, 10) ?? '',
  title: s.title ?? '',
});

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="space-y-1.5 text-sm">
      <span className="font-medium">{label}</span>
      {children}
    </label>
  );
}

function SlotDialog({
  editing,
  options,
  onClose,
}: {
  editing: { id: string | null; form: Form };
  options: TimetableOptions;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [form, setForm] = useState(editing.form);
  const set = (name: keyof Form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [name]: e.target.value }));

  const save = useMutation({
    mutationFn: () => {
      const { dayOfWeek, startTime, endTime, ...optional } = form;
      // An empty choice is sent as null, which clears it on an existing class.
      const body = {
        ...Object.fromEntries(Object.entries(optional).map(([k, v]) => [k, v || null])),
        dayOfWeek: Number(dayOfWeek),
        startTime,
        endTime,
      };
      return editing.id ? updateSlot(editing.id, body) : createSlot(body);
    },
    onSuccess: () => {
      toast.success('Class saved');
      qc.invalidateQueries({ queryKey: ['timetable-slots'] });
      qc.invalidateQueries({ queryKey: ['timetable-weekly'] });
      onClose();
    },
  });

  const choose = (name: keyof Form, label: string, none: string, rows: { id: string; label: string }[]) => (
    <Field label={label}>
      <select className={selectCls} value={form[name]} onChange={set(name)}>
        <option value="">{none}</option>
        {rows.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
      </select>
    </Field>
  );

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editing.id ? 'Edit class' : 'New class'}</DialogTitle>
          <DialogDescription>Rooms, lecturers and students cannot be double-booked.</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (!save.isPending) save.mutate(); }}>
          <div className="grid gap-4 sm:grid-cols-2">
            {choose('semesterId', 'Semester', 'Select…',
              options.semesters
                .filter((s) => (s.status !== 'COMPLETED' && s.status !== 'CLOSED') || s.id === editing.form.semesterId)
                .map((s) => ({ id: s.id, label: s.name })))}
            {choose('courseId', 'Course', 'No course (event)', options.courses.map((c) => ({ id: c.id, label: `${c.code} ${c.title}` })))}
            {choose('sectionId', 'Class', 'Whole course', options.sections
              .filter((s) => !form.semesterId || !s.semesterId || s.semesterId === form.semesterId)
              .map((s) => ({ id: s.id, label: `${s.batch.code} ${s.name}${form.semesterId ? '' : ` · ${s.semester?.name ?? ''}`}` })))}
            {choose('lecturerId', 'Lecturer', 'Not set', options.lecturers.map((l) => ({ id: l.id, label: `${l.firstName} ${l.lastName}` })))}
            {choose('roomId', 'Room', 'Not set', options.rooms.map((r) => ({ id: r.id, label: `${r.code} (${r.capacity} seats)` })))}
            <Field label="Day">
              <select className={selectCls} value={form.dayOfWeek} onChange={set('dayOfWeek')} disabled={Boolean(form.date)}>
                {DAYS.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}
              </select>
            </Field>
            <Field label="Starts">
              <Input type="time" required value={form.startTime} onChange={set('startTime')} />
            </Field>
            <Field label="Ends">
              <Input type="time" required value={form.endTime} onChange={set('endTime')} />
            </Field>
            <Field label="One-off date (leave empty for weekly)">
              <Input type="date" value={form.date} onChange={set('date')} />
            </Field>
            <Field label="Title (needed without a course)">
              <Input value={form.title} onChange={set('title')} />
            </Field>
          </div>
          {save.isError && <p className="text-sm text-destructive" role="alert">{(save.error as Error).message}</p>}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function TimetableSlotsPage() {
  const qc = useQueryClient();
  const options = useQuery({ queryKey: ['timetable-options'], queryFn: timetableOptions });
  const [semesterId, setSemesterId] = useState('');
  const [courseId, setCourseId] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<{ id: string | null; form: Form } | null>(null);
  const [confirm, setConfirm] = useState<Confirmation | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);

  const list = useQuery({
    queryKey: ['timetable-slots', semesterId, courseId, page],
    queryFn: () => listSlots({ semesterId, courseId, page: String(page) }),
    placeholderData: keepPreviousData,
  });
  const remove = useMutation({
    mutationFn: deleteSlot,
    onSuccess: () => {
      toast.success('Class deleted');
      qc.invalidateQueries({ queryKey: ['timetable-slots'] });
      qc.invalidateQueries({ queryKey: ['timetable-weekly'] });
    },
    onError: (e: Error) => toast.error(e.message),
    onSettled: () => setConfirm(null),
  });
  const rows = list.data?.data ?? [];
  const totalPages = Math.max(list.data?.meta.totalPages ?? 1, 1);

  return (
    <div className="space-y-6">
      <PageHeading
        title="Classes"
        description="Every scheduled class, weekly and one-off."
        backHref="/timetable"
        backLabel="Timetable"
        actions={
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setRulesOpen(true)}><Settings2 /> Rules</Button>
            <Button size="sm" disabled={!options.data}
              onClick={() => setEditing({ id: null, form: { ...BLANK, semesterId } })}>
              <Plus /> New class
            </Button>
          </div>
        }
      />

      <Card className="overflow-hidden">
        <div className="flex flex-wrap gap-2 border-b p-3">
          <select aria-label="Semester" className={`${selectCls} sm:w-56`} value={semesterId}
            onChange={(e) => { setSemesterId(e.target.value); setPage(1); }}>
            <option value="">All semesters</option>
            {options.data?.semesters.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <select aria-label="Course" className={`${selectCls} sm:w-64`} value={courseId}
            onChange={(e) => { setCourseId(e.target.value); setPage(1); }}>
            <option value="">All courses</option>
            {options.data?.courses.map((c) => <option key={c.id} value={c.id}>{c.code} {c.title}</option>)}
          </select>
        </div>

        {list.isLoading ? (
          <LoadingState />
        ) : list.isError ? (
          <ErrorState error={list.error} onRetry={() => list.refetch()} />
        ) : !rows.length ? (
          <EmptyState message="No classes match these filters." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead>When</TableHead>
                <TableHead>Course</TableHead>
                <TableHead>Class</TableHead>
                <TableHead>Room</TableHead>
                <TableHead>Lecturer</TableHead>
                <TableHead>Semester</TableHead>
                <TableHead><span className="sr-only">Actions</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((s) => (
                <TableRow key={s.id}>
                  <TableCell>
                    <div className="font-medium">{s.date ? s.date.slice(0, 10) : DAYS[s.dayOfWeek - 1]}</div>
                    <div className="font-mono text-xs text-muted-foreground">{s.startTime}–{s.endTime}</div>
                  </TableCell>
                  <TableCell>
                    {s.course?.code ?? s.title ?? '—'}
                    {s.course && <div className="text-xs text-muted-foreground">{s.course.title}</div>}
                  </TableCell>
                  <TableCell>{s.section ? `${s.section.batch.code} ${s.section.name}` : 'All'}</TableCell>
                  <TableCell>{s.room?.code ?? '—'}</TableCell>
                  <TableCell>{s.lecturer ? `${s.lecturer.firstName} ${s.lecturer.lastName}` : '—'}</TableCell>
                  <TableCell>{s.semester?.name ?? 'None'}</TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="sm" disabled={!options.data}
                        onClick={() => setEditing({ id: s.id, form: toForm(s) })}>
                        Edit
                      </Button>
                      <Button variant="ghost" size="sm" className="text-destructive" aria-label="Delete class"
                        onClick={() =>
                          setConfirm({
                            title: 'Delete this class?',
                            description: `${s.course?.code ?? s.title} ${DAYS[s.dayOfWeek - 1]} ${s.startTime}`,
                            confirmLabel: 'Delete',
                            destructive: true,
                            run: () => remove.mutate(s.id),
                          })
                        }>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}

        <div className="flex items-center justify-between border-t p-3 text-sm text-muted-foreground">
          <span>{list.data?.meta.total ?? 0} classes</span>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
            Page {page} of {totalPages}
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Next</Button>
          </div>
        </div>
      </Card>

      {editing && options.data && <SlotDialog editing={editing} options={options.data} onClose={() => setEditing(null)} />}
      <RulesDialog open={rulesOpen} onClose={() => setRulesOpen(false)} />
      <ConfirmDialog request={confirm} pending={remove.isPending} onClose={() => setConfirm(null)} />
    </div>
  );
}
