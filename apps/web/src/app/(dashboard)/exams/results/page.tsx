'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { GraduationCap, User } from 'lucide-react';
import { studentSnapshot, graduationCheck, type StudentSnapshot, type GraduationCheck } from '@/lib/exams-api';
import { listStudents } from '@/lib/students-api';
import { PageHeading } from '@/components/page-heading';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';

const STANDING_COLOR: Record<string, 'default' | 'secondary' | 'outline' | 'destructive'> = {
  GOOD: 'default',
  SATISFACTORY: 'secondary',
  PROBATION: 'outline',
  WARNING: 'destructive',
};

export default function ResultsPage() {
  const students = useQuery({
    queryKey: ['students-inline'],
    queryFn: () => listStudents({ limit: 500 }),
  });
  const [studentId, setStudentId] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const rows = students.data?.data ?? [];
  const filtered = rows.filter((s) =>
    `${s.user.firstName} ${s.user.lastName} ${s.studentId}`.toLowerCase().includes(search.toLowerCase()),
  );

  const snapshot = useQuery({
    queryKey: ['exam-snapshot', studentId],
    queryFn: () => studentSnapshot(studentId!),
    enabled: Boolean(studentId),
  });
  const grad = useQuery({
    queryKey: ['exam-graduation', studentId],
    queryFn: () => graduationCheck(studentId!),
    enabled: Boolean(studentId),
  });

  return (
    <div className="space-y-6">
      <PageHeading
        title="Results & CGPA"
        description="Published results, GPA per semester, CGPA, academic standing and graduation eligibility."
        backHref="/exams"
        backLabel="Examinations"
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="h-5 w-5" /> Select student
          </CardTitle>
          <CardDescription>Search and pick a student to view their academic transcript snapshot.</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 lg:grid-cols-4">
          <div className="lg:col-span-1">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name or ID…"
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
            />
          </div>
          <div className="lg:col-span-3">
            <div className="max-h-56 space-y-1 overflow-y-auto pr-1">
              {filtered.length === 0 ? (
                <p className="text-sm text-muted-foreground">No students found.</p>
              ) : (
                filtered.map((s) => (
                  <Button
                    key={s.id}
                    variant={s.id === studentId ? 'default' : 'outline'}
                    className="w-full justify-start"
                    onClick={() => setStudentId(s.id)}
                  >
                    <span className="font-medium">{s.user.firstName} {s.user.lastName}</span>
                    <span className="ml-2 font-mono text-xs opacity-70">{s.studentId}</span>
                  </Button>
                ))
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {snapshot.isLoading || grad.isLoading ? (
        <div className="space-y-2">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-14" />
          ))}
        </div>
      ) : snapshot.data && grad.data ? (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="CGPA" value={snapshot.data.cgpa.toFixed(2)} />
            <StatCard
              label="Academic standing"
              value={snapshot.data.academicStanding.label}
              badge={snapshot.data.academicStanding.key}
            />
            <StatCard label="Credits earned" value={String(snapshot.data.totalCreditsEarned)} />
            <StatCard
              label="Graduation eligibility"
              value={grad.data.eligible ? 'Eligible' : 'Not yet eligible'}
              badge={grad.data.eligible ? 'GOOD' : 'WARNING'}
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <GraduationCap className="h-5 w-5" /> Graduation requirements
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-md border p-4">
                  <div className="text-xs text-muted-foreground">Program courses completed</div>
                  <div className="mt-1 text-lg font-semibold">
                    {grad.data.courseRequirements.completed} / {grad.data.courseRequirements.total}
                  </div>
                  <div className="text-xs text-muted-foreground">{grad.data.courseRequirements.fromRequirementCredits}% of required curriculum</div>
                </div>
                <div className="rounded-md border p-4">
                  <div className="text-xs text-muted-foreground">Credit count</div>
                  <div className="mt-1 text-lg font-semibold">{grad.data.courseRequirements.creditCount} credits</div>
                  <div className="text-xs text-muted-foreground">Minimum 30 credits for graduation</div>
                </div>
                <div className="rounded-md border p-4">
                  <div className="text-xs text-muted-foreground">CGPA threshold</div>
                  <div className="mt-1 text-lg font-semibold">{snapshot.data.cgpa.toFixed(2)}</div>
                  <div className="text-xs text-muted-foreground">Minimum 2.00 required</div>
                </div>
              </div>
            </CardContent>
          </Card>

          {snapshot.data.semesters.map((sem) => (
            <Card key={sem.semesterId ?? sem.name}>
              <CardHeader>
                <CardTitle>{sem.name}</CardTitle>
                <CardDescription>
                  GPA {sem.gpa.toFixed(2)} · {sem.courses.length} courses · {sem.creditsEarned} credits
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Course</TableHead>
                      <TableHead>Credits</TableHead>
                      <TableHead>CA</TableHead>
                      <TableHead>Mid</TableHead>
                      <TableHead>Final</TableHead>
                      <TableHead>Total</TableHead>
                      <TableHead>Grade</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sem.courses.map((c) => (
                      <TableRow key={c.courseId + c.id}>
                        <TableCell>
                          <div className="font-medium">{c.course.code}</div>
                          <div className="text-xs text-muted-foreground">{c.course.title}</div>
                        </TableCell>
                        <TableCell>{c.course.credits}</TableCell>
                        <TableCell>{c.continuousScore}</TableCell>
                        <TableCell>{c.midtermScore}</TableCell>
                        <TableCell>{c.finalScore}</TableCell>
                        <TableCell className="font-semibold">{c.total}</TableCell>
                        <TableCell>
                          <Badge variant={c.total >= 50 ? 'default' : 'destructive'}>{c.grade ?? '—'}</Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          ))}
        </>
      ) : (
        <div className="rounded-lg border border-dashed px-6 py-10 text-center text-sm text-muted-foreground">
          Select a student above to view their results and academic snapshot.
        </div>
      )}
    </div>
  );

  function StatCard({ label, value, badge }: { label: string; value: string; badge?: string }) {
    return (
      <Card>
        <CardHeader>
          <CardDescription>{label}</CardDescription>
          <CardTitle className="text-2xl">
            {badge ? <Badge variant={STANDING_COLOR[badge] ?? 'outline'}>{value}</Badge> : value}
          </CardTitle>
        </CardHeader>
      </Card>
    );
  }
}