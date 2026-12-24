'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  FileText,
  GraduationCap,
  Gauge,
  Receipt,
  Bell,
  User,
  ShieldCheck,
  MapPin,
  Building2,
  Layers,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { listStudents, StudentListRow } from '@/lib/students-api';
import { CurrentSemesterBadge } from '@/components/current-semester-badge';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader } from '@/components/ui/card';

interface Feature {
  title: string;
  description: string;
  icon: LucideIcon;
  href?: string;
  accent?: string;
}

const FEATURES: Feature[] = [
  { title: 'Courses', description: 'Enrolled courses and materials', icon: BookOpen, href: '/student/courses' },
  { title: 'Timetable', description: 'Weekly class schedule', icon: CalendarDays, href: '/student/timetable' },
  { title: 'Attendance', description: 'Attendance records by course', icon: ClipboardCheck, href: '/student/attendance' },
  { title: 'Assignments', description: 'Tasks, due dates and submissions', icon: FileText, href: '/student/assignments' },
  { title: 'Results', description: 'Semester results per course', icon: GraduationCap, href: '/student/results' },
  { title: 'GPA & Transcript', description: 'Cumulative GPA and transcripts', icon: Gauge, href: '/student/transcript' },
  { title: 'Fees', description: 'Fee structure, payments and balances', icon: Receipt, href: '/student/fees' },
  { title: 'Notifications', description: 'Announcements and alerts', icon: Bell, href: '/student/notifications' },
  { title: 'Profile', description: 'View and manage personal data', icon: User, href: '/profile' },
];

function statusVariant(status: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  switch (status) {
    case 'ACTIVE':
      return 'default';
    case 'SUSPENDED':
    case 'INACTIVE':
      return 'destructive';
    case 'GRADUATED':
    case 'ALUMNI':
      return 'outline';
    default:
      return 'secondary';
  }
}

export default function StudentHomePage() {
  const { user } = useAuth();

  const { data, isLoading } = useQuery({
    queryKey: ['students'],
    queryFn: () => listStudents({ limit: 100 }),
    enabled: Boolean(user),
  });

  const me = useMemo<StudentListRow | undefined>(
    () => data?.data.find((s) => s.user.id === user?.id),
    [data, user],
  );

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-32 w-full" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[...Array(9)].map((_, i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Student Dashboard</h1>
          <p className="text-sm text-muted-foreground">Welcome back, {me?.user.firstName ?? user?.firstName}.</p>
        </div>
        <CurrentSemesterBadge />
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-4 p-6">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary text-2xl font-semibold text-primary-foreground">
              {me?.user.firstName[0]}
              {me?.user.lastName[0]}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-semibold">
                  {me?.user.firstName ?? ''} {me?.user.lastName ?? ''}
                </h2>
                {me && <Badge variant={statusVariant(me.status)}>{me.status}</Badge>}
              </div>
              <p className="font-mono text-sm text-muted-foreground">{me?.studentId ?? '—'}</p>
              <p className="mt-1 text-sm text-muted-foreground">{me?.user.email}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-x-10 gap-y-3 text-sm sm:grid-cols-3">
            <Summary icon={<GraduationCap />} label="Program" value={me?.program} />
            <Summary icon={<ShieldCheck />} label="Department" value={me?.department} />
            <Summary icon={<Building2 />} label="Campus" value={me?.campus?.name} />
            <Summary icon={<Layers />} label="Year" value={me?.yearOfStudy?.toString()} />
            <Summary
              icon={<CalendarDays />}
              label="Current Semester"
              value={me?.currentSemester ? `${me.currentSemester.name} · ${me.currentSemester.academicYear.name}` : undefined}
            />
            <Summary icon={<Gauge />} label="GPA" value={me?.currentGpa != null ? me.currentGpa.toFixed(2) : undefined} />
            <Summary icon={<MapPin />} label="Student ID" value={me?.studentId} />
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((f) => (
          <Card key={f.title} className="transition-shadow hover:shadow-md">
            <CardContent className="p-5">
              <div className="flex items-start justify-between">
                <div className="rounded-lg bg-primary/10 p-3 text-primary">
                  <f.icon className="h-5 w-5" />
                </div>
                {!f.href && (
                  <Badge variant="secondary" className="text-[10px]">
                    In development
                  </Badge>
                )}
              </div>
              <h3 className="mt-4 text-sm font-semibold">{f.title}</h3>
              <p className="mt-1 text-xs text-muted-foreground">{f.description}</p>
            </CardContent>
            {f.href && (
              <CardHeader className="p-0">
                <Link
                  href={f.href}
                  className="block border-t px-5 py-3 text-xs font-medium text-primary hover:bg-accent"
                >
                  Open {f.title} →
                </Link>
              </CardHeader>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}

function Summary({ icon, label, value }: { icon: React.ReactNode; label: string; value?: string | null }) {
  return (
    <div className="flex items-center gap-2 text-muted-foreground">
      <span className="flex h-7 w-7 items-center justify-center rounded-md bg-muted text-foreground">{icon}</span>
      <div>
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="font-medium text-foreground">{value ?? '—'}</p>
      </div>
    </div>
  );
}