'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Card } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingState } from '@/components/data/states';
import { areaOptions } from '@/lib/area';

const LINKS = [
  { href: '/exams', title: 'Result approval', text: 'Approve or return marks, and decide on changes.' },
  { href: '/exams/results', title: 'Student results', text: 'Results, CGPA and standing for a student.' },
  { href: '/registrar/academic-history', title: 'Student records', text: 'Academic history and transcripts.' },
  { href: '/reports/academic', title: 'Academic reports', text: 'On screen, in Excel or in PDF.' },
];

export function AreaDashboard() {
  const options = useQuery(areaOptions);
  if (options.isLoading) return <LoadingState />;
  if (options.isError || !options.data) return <ErrorState error={options.error} onRetry={() => options.refetch()} />;
  const { programs } = options.data;

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <h2 className="font-semibold">Your programs</h2>
        {programs.length ? (
          <p className="text-sm text-muted-foreground">{programs.map((p) => p.name).join(', ')}</p>
        ) : (
          <EmptyState message="No programs yet. Ask the registrar to set you as Dean of a faculty or Head of a department." />
        )}
      </Card>
      <div className="grid gap-4 sm:grid-cols-2">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href}>
            <Card className="h-full p-4 hover:bg-muted/50">
              <h3 className="font-semibold">{l.title}</h3>
              <p className="text-sm text-muted-foreground">{l.text}</p>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
