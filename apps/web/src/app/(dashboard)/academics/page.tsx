import Link from 'next/link';
import { Building2, Landmark, GraduationCap, Layers, BookOpen, Link2, CalendarDays, ArrowRightCircle, ArrowRightLeft, Clock, Users, UserCheck, Award, type LucideIcon } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';

interface Item {
  href: string;
  label: string;
  icon: LucideIcon;
  desc: string;
}
interface Group {
  title: string;
  items: Item[];
}

const GROUPS: Group[] = [
  {
    title: 'Organisation',
    items: [
      { href: '/academics/faculties', label: 'Faculties', icon: Building2, desc: 'Top-level academic units' },
      { href: '/academics/departments', label: 'Departments', icon: Landmark, desc: 'Departments within a faculty' },
      { href: '/academics/programs', label: 'Programs', icon: GraduationCap, desc: 'Degrees & qualifications' },
    ],
  },
  {
    title: 'Curriculum',
    items: [
      { href: '/academics/categories', label: 'Course Categories', icon: Layers, desc: 'CORE / ELECTIVE grouping' },
      { href: '/academics/courses', label: 'Courses', icon: BookOpen, desc: 'Courses, credits & lecturers' },
      { href: '/academics/program-courses', label: 'Program Courses', icon: Link2, desc: 'Link courses to programs' },
    ],
  },
  {
    title: 'Calendar',
    items: [
      { href: '/academics/academic-years', label: 'Academic Years', icon: CalendarDays, desc: 'Session periods' },
      { href: '/academics/semesters', label: 'Semesters', icon: CalendarDays, desc: 'Terms within a year' },
      { href: '/academics/shifts', label: 'Shifts', icon: Clock, desc: 'Morning, afternoon, evening' },
      { href: '/academics/batches', label: 'Batches', icon: Users, desc: 'Intake groups per program' },
    ],
  },
  {
    title: 'Operations',
    items: [
      { href: '/academics/registration', label: 'Course Registration', icon: Link2, desc: 'Enroll & drop students' },
      { href: '/academics/semester-promotion', label: 'Semester Promotion', icon: ArrowRightCircle, desc: 'Move students to next semester' },
      { href: '/academics/student-transfers', label: 'Student Transfers', icon: ArrowRightLeft, desc: 'Shift, batch & semester changes' },
      { href: '/academics/course-assignments', label: 'Course Assignments', icon: UserCheck, desc: 'Assign courses to lecturers' },
      { href: '/academics/graduation-audit', label: 'Graduation Audit', icon: Award, desc: 'Check eligibility' },
    ],
  },
];

export default function AcademicsPage() {
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Academic Management</h1>
        <p className="text-sm text-muted-foreground">Faculties, programmes, curriculum, calendar and academic operations.</p>
      </div>
      {GROUPS.map((group) => (
        <div key={group.title} className="space-y-3">
          <h2 className="text-sm font-medium uppercase tracking-wide text-muted-foreground">{group.title}</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {group.items.map((item) => {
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
      ))}
    </div>
  );
}