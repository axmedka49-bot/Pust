'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  CalendarDays,
  ClipboardCheck,
  FileText,
  ClipboardList,
  TrendingUp,
  MessageSquare,
  type LucideIcon,
} from 'lucide-react';
import { getLecturerOverview } from '@/lib/lecturer-api';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { PageHeading } from '@/components/page-heading';

interface Tile {
  title: string;
  description: string;
  icon: LucideIcon;
  href: string;
}

const TILES: Tile[] = [
  { title: 'Timetable', description: 'Weekly teaching schedule', icon: CalendarDays, href: '/lecturer/timetable' },
  { title: 'Attendance', description: 'Mark and review course attendance', icon: ClipboardCheck, href: '/lecturer/attendance' },
  { title: 'Assignments', description: 'Post, monitor and grade assignments', icon: FileText, href: '/lecturer/assignments' },
  { title: 'Grade Entry', description: 'Enter marks for exams and assessments', icon: ClipboardList, href: '/lecturer/grade-entry' },
  { title: 'Student Progress', description: 'Attendance rates and academic progress', icon: TrendingUp, href: '/lecturer/progress' },
  { title: 'Messaging', description: 'Message students in your courses', icon: MessageSquare, href: '/lecturer/messaging' },
];

export default function LecturerDashboardPage() {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['lecturer-overview'],
    queryFn: getLecturerOverview,
  });

  const stats = data
    ? [
        { label: 'Courses', value: data.courseCount },
        { label: 'Students', value: data.studentCount },
        { label: 'Assignments', value: data.assignmentCount },
        { label: 'Pending grading', value: data.pendingGradingCount },
      ]
    : [];

  return (
    <div className="space-y-8">
      <PageHeading
        hideBack
        title="Lecturer Dashboard"
        description={data ? `Welcome back, ${data.lecturer.name}` : 'Your teaching overview.'}
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {isLoading
          ? [...Array(4)].map((_, i) => <Skeleton key={i} className="h-24" />)
          : isError
            ? <p className="text-sm text-destructive">Failed to load overview. {(error as Error).message}</p>
            : stats.map((s) => (
                <Card key={s.label}>
                  <CardContent className="p-5">
                    <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{s.label}</p>
                    <p className="mt-2 text-3xl font-semibold">{s.value}</p>
                  </CardContent>
                </Card>
              ))}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {TILES.map((t) => {
          const Icon = t.icon;
          return (
            <Link key={t.href} href={t.href} className="group">
              <Card className="h-full transition hover:border-primary/50">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Icon className="h-5 w-5 text-primary" /> {t.title}
                  </CardTitle>
                  <CardDescription>{t.description}</CardDescription>
                </CardHeader>
              </Card>
            </Link>
          );
        })}
      </div>
    </div>
  );
}