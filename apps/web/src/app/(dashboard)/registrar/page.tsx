import Link from 'next/link';
import { FileInput, FileSpreadsheet, GraduationCap, FileText, UserPlus, type LucideIcon } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';

const ITEMS: { href: string; label: string; icon: LucideIcon; desc: string }[] = [
  { href: '/registrar/register', label: 'Register Student', icon: UserPlus, desc: 'Create a full student record with parents and documents' },
  { href: '/registrar/import', label: 'Import Students', icon: FileSpreadsheet, desc: 'Add many students at once from an Excel file' },
  { href: '/registrar/admissions', label: 'Admissions', icon: FileInput, desc: 'Applicant intake, review and enrolment decisions' },
  { href: '/registrar/academic-history', label: 'Academic History', icon: FileText, desc: 'Transcript and academic records per student' },
  { href: '/registrar/graduation', label: 'Graduation', icon: GraduationCap, desc: 'Eligibility audit and graduation confirmation' },
];

export default function RegistrarPage() {
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Registrar</h1>
        <p className="text-sm text-muted-foreground">Admissions, student registration, academic history and graduation.</p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-2">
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