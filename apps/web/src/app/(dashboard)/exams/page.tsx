import Link from 'next/link';
import { FileStack, ListChecks, FileSpreadsheet, GraduationCap, LayoutTemplate, Megaphone, type LucideIcon } from 'lucide-react';
import { PageHeading } from '@/components/page-heading';
import { Card, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';

const ITEMS: { href: string; label: string; icon: LucideIcon; desc: string }[] = [
  { href: '/exams/exams', label: 'Exams', icon: FileStack, desc: 'Continuous assessment, midterm, final and practical exam definitions' },
  { href: '/exams/marks', label: 'Mark Entry', icon: ListChecks, desc: 'Enter and submit marks per exam against the enrolled roster' },
  { href: '/exams/grades', label: 'Grades', icon: FileSpreadsheet, desc: 'Compute, approve and publish assessment grades' },
  { href: '/exams/results', label: 'Results & CGPA', icon: GraduationCap, desc: 'Published results, GPA/CGPA, academic standing and graduation eligibility' },
  { href: '/exams/templates', label: 'Exam Types', icon: LayoutTemplate, desc: 'Standard exam templates shared across faculties (final, midterm, CAT, attendance)' },
  { href: '/exams/final-review', label: 'Final Review', icon: Megaphone, desc: 'Review and release final exam results per course to students' },
];

export default function ExamsPage() {
  return (
    <div className="space-y-8">
      <PageHeading
        hideBack
        title="Examinations"
        description="Exam scheduling, mark entry, grade approval and result publishing."
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
