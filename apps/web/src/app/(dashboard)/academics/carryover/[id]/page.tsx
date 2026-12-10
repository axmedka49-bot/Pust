'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { listAll } from '@/lib/academics';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ConfirmDialog, type Confirmation } from '@/components/data/confirm-dialog';
import { EmptyState, ErrorState, LoadingState } from '@/components/data/states';

interface Course {
  courseId: string;
  code: string;
  title: string;
  credits: number;
  grade: string;
  attempts: number;
  registeredIn: string | null;
  equivalents: { id: string; label: string }[];
}

interface Attempt {
  key: string;
  registrationId: string | null;
  code: string;
  semester: string | null;
  type: string | null;
  status: string;
  score: number | null;
  grade: string | null;
  passed: boolean | null;
  fee: number | null;
  feeStatus: string | null;
  cancellable: boolean;
}

interface Detail {
  studentId: string;
  name: string;
  program: string | null;
  maxAttempts: number;
  outstanding: Course[];
  improvable: Course[];
  history: Attempt[];
}

const URL = '/api/v1/academics/carryover';
const selectCls = 'h-9 w-full rounded-md border border-input bg-background px-3 text-sm';
const words = (v: string) => v.charAt(0) + v.slice(1).toLowerCase().replace(/_/g, ' ');

export default function CarryoverStudentPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const [semesterId, setSemesterId] = useState('');
  const [offering, setOffering] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState<Confirmation | null>(null);

  const semesters = useQuery({ queryKey: ['academics-refs', 'semesters', 'rows'], queryFn: () => listAll('semesters') });
  const detail = useQuery({ queryKey: ['carryover-student', id], queryFn: () => api<Detail>(`${URL}/students/${id}`) });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['carryover-student', id] });
    qc.invalidateQueries({ queryKey: ['carryover-students'] });
  };
  const register = useMutation({
    mutationFn: (course: Course) =>
      api(`${URL}/students/${id}`, {
        method: 'POST',
        body: { courseId: course.courseId, semesterId, offeringCourseId: offering[course.courseId] || undefined },
      }),
    onSuccess: () => {
      toast.success('Course registered');
      refresh();
    },
    onError: (error: Error) => toast.error(error.message),
    onSettled: () => setConfirm(null),
  });
  const cancel = useMutation({
    mutationFn: (registrationId: string) =>
      api<{ refundNeeded: boolean }>(`${URL}/registrations/${registrationId}/cancel`, { method: 'POST' }),
    onSuccess: (r) => {
      toast.success(r.refundNeeded ? 'Cancelled. The paid fee needs a refund or is reused on re-registration.' : 'Cancelled');
      refresh();
    },
    onError: (error: Error) => toast.error(error.message),
    onSettled: () => setConfirm(null),
  });

  if (detail.isLoading) return <LoadingState />;
  if (detail.isError || !detail.data) return <ErrorState error={detail.error} onRetry={() => detail.refetch()} />;
  const d = detail.data;
  const open = semesters.data?.filter((s) => s.status !== 'COMPLETED' && s.status !== 'CLOSED');

  const courses = (rows: Course[], action: string) => (
    <Table>
      <TableHeader>
        <TableRow className="bg-muted/50">
          <TableHead>Course</TableHead>
          <TableHead>Credits</TableHead>
          <TableHead>Best grade</TableHead>
          <TableHead>Attempts</TableHead>
          <TableHead>Take as</TableHead>
          <TableHead><span className="sr-only">Actions</span></TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((c) => {
          const used = d.maxAttempts > 0 && c.attempts >= d.maxAttempts;
          return (
            <TableRow key={c.courseId}>
              <TableCell>
                {c.code}
                <span className="block text-xs text-muted-foreground">{c.title}</span>
              </TableCell>
              <TableCell>{c.credits}</TableCell>
              <TableCell>{c.grade}</TableCell>
              <TableCell>{d.maxAttempts ? `${c.attempts} of ${d.maxAttempts}` : c.attempts}</TableCell>
              <TableCell>
                <select aria-label={`Course to take for ${c.code}`} className={selectCls} value={offering[c.courseId] ?? ''}
                  onChange={(e) => setOffering((v) => ({ ...v, [c.courseId]: e.target.value }))}>
                  <option value="">{c.code}</option>
                  {c.equivalents.map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}
                </select>
              </TableCell>
              <TableCell className="text-right">
                {c.registeredIn ? (
                  <Badge variant="secondary">Registered: {c.registeredIn}</Badge>
                ) : used ? (
                  <span className="text-sm text-destructive">No attempts left</span>
                ) : (
                  <Button size="sm" disabled={!semesterId || register.isPending}
                    title={semesterId ? undefined : 'Choose a semester first'}
                    onClick={() =>
                      setConfirm({
                        title: `${action} ${c.code}?`,
                        description: 'A new attempt is recorded and any retake fee is invoiced to the student. The earlier result is kept.',
                        confirmLabel: 'Register',
                        run: () => register.mutate(c),
                      })
                    }>
                    {action}
                  </Button>
                )}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );

  return (
    <div className="space-y-4">
      <div>
        <Link href="/academics/carryover" className="text-sm text-primary hover:underline">Carryover and retakes</Link>
        <h1 className="text-xl font-semibold">{d.name}</h1>
        <p className="text-sm text-muted-foreground">{d.studentId}{d.program ? ` · ${d.program}` : ''}</p>
      </div>

      <Card className="p-4">
        <label className="block max-w-sm space-y-1 text-sm">
          <span className="text-muted-foreground">Register into semester</span>
          <select className={selectCls} value={semesterId} onChange={(e) => setSemesterId(e.target.value)}>
            <option value="">Select a semester</option>
            {open?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <p className="mt-2 text-xs text-muted-foreground">
          The student must already be registered for the semester.{' '}
          <Link href="/academics/semester-registration" className="text-primary hover:underline">Semester registration</Link>
        </p>
      </Card>

      <Card className="overflow-hidden">
        <h2 className="border-b p-3 font-medium">Failed courses</h2>
        {d.outstanding.length ? courses(d.outstanding, 'Carry over') : <EmptyState message="No outstanding failed courses." />}
      </Card>

      {d.improvable.length > 0 && (
        <Card className="overflow-hidden">
          <h2 className="border-b p-3 font-medium">Passed courses open for retake</h2>
          {courses(d.improvable, 'Retake')}
        </Card>
      )}

      <Card className="overflow-hidden">
        <h2 className="border-b p-3 font-medium">Attempt history</h2>
        {!d.history.length ? (
          <EmptyState message="No attempts recorded." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead>Course</TableHead>
                <TableHead>Semester</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Result</TableHead>
                <TableHead>Fee</TableHead>
                <TableHead><span className="sr-only">Actions</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {d.history.map((a) => (
                <TableRow key={a.key}>
                  <TableCell>{a.code}</TableCell>
                  <TableCell>{a.semester ?? '—'}</TableCell>
                  <TableCell>{a.type ? words(a.type) : '—'}</TableCell>
                  <TableCell>
                    {a.grade ? (
                      <span className={a.passed ? undefined : 'text-destructive'}>
                        {a.grade} ({a.score})
                      </span>
                    ) : (
                      words(a.status)
                    )}
                  </TableCell>
                  <TableCell>{a.fee === null ? '—' : `${a.fee.toFixed(2)} · ${words(a.feeStatus!)}`}</TableCell>
                  <TableCell className="text-right">
                    {a.cancellable && (
                      <Button size="sm" variant="ghost"
                        onClick={() =>
                          setConfirm({
                            title: `Cancel ${a.code}?`,
                            description: 'An unpaid retake fee is cancelled with the registration.',
                            confirmLabel: 'Cancel registration',
                            destructive: true,
                            run: () => cancel.mutate(a.registrationId!),
                          })
                        }>
                        Cancel
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      <ConfirmDialog request={confirm} pending={register.isPending || cancel.isPending} onClose={() => setConfirm(null)} />
    </div>
  );
}
