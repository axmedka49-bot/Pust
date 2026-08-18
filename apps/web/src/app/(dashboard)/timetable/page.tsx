import Link from 'next/link';
import { CalendarDays, LayoutGrid, DoorOpen, ListChecks, Scale, Wand2, type LucideIcon } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';

const ITEMS: { href: string; label: string; icon: LucideIcon; desc: string }[] = [
  { href: '/timetable/weekly', label: 'Weekly View', icon: CalendarDays, desc: 'Grid of sessions across the teaching week with rooms and lecturers' },
  { href: '/timetable/calendar', label: 'Calendar', icon: CalendarDays, desc: 'Month calendar with dated sessions and recurring weekly slots' },
  { href: '/timetable/rooms', label: 'Rooms', icon: DoorOpen, desc: 'Lecture halls, laboratories and seminar rooms with capacity' },
  { href: '/timetable/slots', label: 'Slots', icon: ListChecks, desc: 'Every scheduled session — create, edit and delete bookings' },
  { href: '/timetable/scheduling', label: 'Scheduling', icon: Wand2, desc: 'Auto-schedule courses into free rooms and lecturer availability' },
  { href: '/timetable/conflicts', label: 'Conflicts', icon: Scale, desc: 'Detect overlapping rooms, lecturers and student cohorts' },
];

export default function TimetablePage() {
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Timetable</h1>
        <p className="text-sm text-muted-foreground">Course scheduling, room allocation, lecturer availability and conflict detection.</p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <Link key={item.href} href={item.href} className="group">
              <Card className="h-full transition hover:border-primary/50">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Icon className="h-5 w-5 text-primary" /> {item.label}
                  </CardTitle>
                  <CardDescription>{item.desc}</CardDescription>
                </CardHeader>
              </Card>
            </Link>
          );
        })}
      </div>
    </div>
  );
}