'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { createEntity, deleteEntity, listEntity, updateEntity } from '@/lib/academics';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ConfirmDialog, type Confirmation } from '@/components/data/confirm-dialog';
import { EmptyState, ErrorState, LoadingState } from '@/components/data/states';
import { options, Pick, selectCls, useLecturers, useRows, type ClassRow } from './shared';

interface Offering {
  id: string;
  course: { id: string; code: string; title: string };
  lecturer: { id: string; firstName: string; lastName: string };
}

/** The courses a class takes this semester, each with its lecturer. */
export function ClassCourses({ section }: { section: ClassRow }) {
  const qc = useQueryClient();
  const [courseId, setCourseId] = useState('');
  const [lecturerId, setLecturerId] = useState('');
  const [confirm, setConfirm] = useState<Confirmation | null>(null);
  const courses = useRows('courses');
  const lecturers = useLecturers();
  const editable = !section.locked && section.active;

  const offerings = useQuery({
    queryKey: ['class-courses', section.id],
    queryFn: () => listEntity<Offering>('course-assignments', { sectionId: section.id }),
  });
  const rows = offerings.data?.data ?? [];
  const refresh = () => {
    for (const key of ['class-courses', 'class', 'classes']) qc.invalidateQueries({ queryKey: [key] });
    qc.invalidateQueries({ queryKey: ['academics', 'course-assignments'] });
  };

  const add = useMutation({
    mutationFn: () =>
      createEntity('course-assignments', {
        courseId,
        lecturerId,
        semesterId: section.semesterId,
        sectionId: section.id,
      }),
    onSuccess: () => {
      toast.success('Course assigned');
      setCourseId('');
      setLecturerId('');
      refresh();
    },
  });
  const change = useMutation({
    mutationFn: (v: { id: string; lecturerId: string }) =>
      updateEntity('course-assignments', v.id, { lecturerId: v.lecturerId }),
    onSuccess: () => {
      toast.success('Lecturer changed');
      refresh();
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const remove = useMutation({
    mutationFn: (id: string) => deleteEntity('course-assignments', id),
    onSuccess: () => {
      toast.success('Course removed from the class');
      refresh();
    },
    onError: (error: Error) => toast.error(error.message),
    onSettled: () => setConfirm(null),
  });

  const lecturerItems = (lecturers.data ?? []).map((l) => ({ id: l.id, label: `${l.firstName} ${l.lastName}` }));
  const offered = new Set(rows.map((r) => r.course.id));

  return (
    <Card className="overflow-hidden">
      <div className="border-b p-3">
        <h2 className="font-semibold">Courses and lecturers</h2>
      </div>
      {editable && (
        <div className="space-y-2 border-b p-3">
          <div className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
            <Pick
              id="course"
              label="Course"
              value={courseId}
              items={options(
                courses.data?.filter((c) => c.active && !offered.has(c.id as string)),
                (c) => `${c.code} — ${c.title}`,
              )}
              onChange={setCourseId}
            />
            <Pick id="lecturer" label="Lecturer" value={lecturerId} items={lecturerItems} onChange={setLecturerId} />
            <Button disabled={!courseId || !lecturerId || add.isPending} onClick={() => add.mutate()}>
              {add.isPending ? 'Assigning…' : 'Assign'}
            </Button>
          </div>
          {add.isError && (
            <p className="text-sm text-destructive" role="alert">
              {(add.error as Error).message}
            </p>
          )}
        </div>
      )}
      {offerings.isLoading ? (
        <LoadingState />
      ) : offerings.isError ? (
        <ErrorState error={offerings.error} onRetry={() => offerings.refetch()} />
      ) : !rows.length ? (
        <EmptyState message="No courses assigned to this class yet." />
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50">
              <TableHead>Course</TableHead>
              <TableHead>Lecturer</TableHead>
              <TableHead className="w-16">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell>
                  <div className="font-medium">{r.course.title}</div>
                  <div className="font-mono text-xs text-muted-foreground">{r.course.code}</div>
                </TableCell>
                <TableCell>
                  {editable ? (
                    <select
                      aria-label={`Lecturer of ${r.course.code}`}
                      className={`${selectCls} max-w-xs`}
                      value={r.lecturer.id}
                      disabled={change.isPending}
                      onChange={(e) => e.target.value && change.mutate({ id: r.id, lecturerId: e.target.value })}
                    >
                      {lecturerItems.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    `${r.lecturer.firstName} ${r.lecturer.lastName}`
                  )}
                </TableCell>
                <TableCell>
                  {!section.locked && (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove ${r.course.code}`}
                      onClick={() =>
                        setConfirm({
                          title: `Remove ${r.course.code} from ${section.name}?`,
                          description: 'The lecturer will no longer see this class under the course.',
                          confirmLabel: 'Remove',
                          destructive: true,
                          run: () => remove.mutate(r.id),
                        })
                      }
                    >
                      <Trash2 />
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <ConfirmDialog request={confirm} pending={remove.isPending} onClose={() => setConfirm(null)} />
    </Card>
  );
}
