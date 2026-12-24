'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ClipboardCheck, History, Save } from 'lucide-react';
import { getLecturerOverview, getCourseAttendance, saveCourseAttendance } from '@/lib/lecturer-api';
import { PageHeading } from '@/components/page-heading';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

const todayLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${`${d.getMonth() + 1}`.padStart(2, '0')}-${`${d.getDate()}`.padStart(2, '0')}`;
};

type StatusKey = 'PRESENT' | 'LATE' | 'ABSENT';

const STATUS_KEYS: StatusKey[] = ['PRESENT', 'LATE', 'ABSENT'];
const STATUS_META: Record<StatusKey, { label: string; pill: string }> = {
  PRESENT: { label: 'Present', pill: 'bg-emerald-600 text-white border-emerald-600' },
  LATE: { label: 'Late', pill: 'bg-orange-500 text-white border-orange-500' },
  ABSENT: { label: 'Absent', pill: 'bg-red-600 text-white border-red-600' },
};
const STATUS_INACTIVE: Record<StatusKey, string> = {
  PRESENT: 'text-emerald-700 border-emerald-300 hover:bg-emerald-50',
  LATE: 'text-orange-700 border-orange-300 hover:bg-orange-50',
  ABSENT: 'text-red-700 border-red-300 hover:bg-red-50',
};

export default function AttendancePage() {
  const qc = useQueryClient();
  const overview = useQuery({ queryKey: ['lecturer-overview'], queryFn: getLecturerOverview });

  const [courseId, setCourseId] = useState<string>('');
  const [date, setDate] = useState<string>(todayLocal());
  const [statuses, setStatuses] = useState<Record<string, string>>({});

  const { data, isLoading } = useQuery({
    queryKey: ['lecturer-attendance', courseId, date],
    queryFn: () => getCourseAttendance(courseId, date),
    enabled: !!courseId,
  });

  const save = useMutation({
    mutationFn: () => {
      const roster = data?.roster ?? [];
      const records = roster
        .map((s) => ({ studentProfileId: s.studentProfileId, status: statuses[s.studentProfileId] ?? s.status ?? 'PRESENT' }))
        .filter((r) => r.status !== 'PRESENT');
      return saveCourseAttendance(courseId, date, records);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['lecturer-attendance'] });
      setStatuses({});
    },
  });

  const courses = overview.data?.courses ?? [];
  const roster = data?.roster ?? [];
  const sessions = data?.sessions ?? [];
  const taken = !!data?.taken;
  const currentStatus = (id: string): StatusKey => {
    const s: string = statuses[id] ?? data?.roster.find((r) => r.studentProfileId === id)?.status ?? 'PRESENT';
    return s === 'EXCUSED' ? 'PRESENT' : (s as StatusKey);
  };

  const pickDate = (d: string) => {
    setDate(d);
    setStatuses({});
  };

  return (
    <div className="space-y-6">
      <PageHeading
        title="Attendance"
        description={
          taken
            ? 'This session is already saved — you can only update existing marks, not add new attendance.'
            : 'Everyone defaults to Present — mark only the Late and Absent students. Attendance is saved once per session.'
        }
        backHref="/lecturer"
        backLabel="Dashboard"
        actions={
          <Button onClick={() => save.mutate()} disabled={!courseId || save.isPending}>
            {save.isPending ? 'Saving…' : (<><Save className="mr-2 h-4 w-4" /> {taken ? 'Update attendance' : 'Save attendance'}</>)}
          </Button>
        }
      />

      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">Course</span>
          <select
            value={courseId}
            onChange={(e) => { setCourseId(e.target.value); setStatuses({}); }}
            className="h-9 min-w-56 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="">Select course…</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>{c.code} — {c.title}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">Date</span>
          <input
            type="date"
            value={date}
            onChange={(e) => pickDate(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-3 text-sm"
          />
        </div>
        {sessions.length > 0 ? (
          <div className="space-y-1.5">
            <span className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
              <History className="h-3 w-3" /> Previous sessions
            </span>
            <select
              value={data?.date ?? ''}
              onChange={(e) => e.target.value && pickDate(e.target.value)}
              className="h-9 min-w-44 rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="">Select a past date…</option>
              {sessions.map((d) => (
                <option key={d} value={d}>{new Date(`${d}T00:00:00`).toLocaleDateString()}</option>
              ))}
            </select>
          </div>
        ) : null}
        <div className="flex-1" />
        {data ? (
          <div className="flex items-center gap-2">
            {STATUS_KEYS.map((k) => (
              <span
                key={k}
                className={`rounded-full px-2.5 py-0.5 text-xs font-medium text-white ${STATUS_META[k].pill}`}
              >
                {STATUS_META[k].label}: {data.summary[k] ?? 0}
              </span>
            ))}
          </div>
        ) : null}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ClipboardCheck className="h-5 w-5" /> Roster
          </CardTitle>
        </CardHeader>
        <CardContent>
          {!courseId ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Select a course to load the roster.</p>
          ) : isLoading ? (
            <div className="space-y-2">
              {[...Array(5)].map((_, i) => <Skeleton key={i} className="h-10" />)}
            </div>
          ) : roster.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No enrolled students for this course.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-40">Student ID</TableHead>
                  <TableHead>Full name</TableHead>
                  <TableHead className="w-80">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {roster.map((s) => {
                  const active = currentStatus(s.studentProfileId);
                  return (
                    <TableRow key={s.studentProfileId}>
                      <TableCell className="font-mono text-xs text-muted-foreground">{s.studentId}</TableCell>
                      <TableCell className="font-medium">{s.name}</TableCell>
                      <TableCell>
                        {s.blocked ? (
                          <span className="text-xs text-destructive">
                            Attendance stopped — fees unpaid. Not recorded until finance clears the student.
                          </span>
                        ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {STATUS_KEYS.map((k) => (
                            <button
                              key={k}
                              type="button"
                              onClick={() => setStatuses((p) => ({ ...p, [s.studentProfileId]: k }))}
                              className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                                active === k ? STATUS_META[k].pill : STATUS_INACTIVE[k]
                              }`}
                            >
                              {STATUS_META[k].label}
                            </button>
                          ))}
                        </div>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
