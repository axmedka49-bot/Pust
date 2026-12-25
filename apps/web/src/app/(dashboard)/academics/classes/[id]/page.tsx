'use client';

import { use, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Pencil } from 'lucide-react';
import { api } from '@/lib/api';
import { PageHeading } from '@/components/page-heading';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ErrorState, LoadingState } from '@/components/data/states';
import { ClassCourses } from '@/components/academics/classes/class-courses';
import { ClassDialog } from '@/components/academics/classes/class-dialog';
import { ClassStudents } from '@/components/academics/classes/class-students';
import type { ClassRow } from '@/components/academics/classes/shared';

export default function ClassPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [editing, setEditing] = useState(false);
  const query = useQuery({ queryKey: ['class', id], queryFn: () => api<ClassRow>(`/api/v1/academics/classes/${id}`) });

  if (query.isLoading) return <LoadingState />;
  if (query.isError || !query.data) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  const c = query.data;
  const { program } = c.batch;

  const facts = [
    ['Class code', c.code ?? '—'],
    ['Academic year', c.semester?.academicYear.name ?? '—'],
    ['Semester', c.semester?.name ?? 'Not set'],
    ['Faculty', program.department.faculty.name],
    ['Department', program.department.name],
    ['Program', program.name],
    ['Batch', c.batch.name],
    ['Shift', c.shift?.name ?? '—'],
    ['Coordinator', c.coordinator ? `${c.coordinator.firstName} ${c.coordinator.lastName}` : '—'],
    ['Status', c.locked ? 'Finished' : c.active ? 'Active' : 'Inactive'],
    ['Students', c.capacity === null ? String(c.enrolled) : `${c.enrolled} of ${c.capacity}`],
    ['Places left', c.remaining === null ? 'No limit' : String(c.remaining)],
  ];

  return (
    <div className="space-y-6">
      <PageHeading
        title={c.name}
        description={c.locked ? 'This semester has finished, so the class is kept as a record.' : `${program.name} · ${c.batch.name}`}
        backHref="/academics/classes"
        backLabel="Classes"
        actions={
          !c.locked && (
            <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
              <Pencil /> Edit class
            </Button>
          )
        }
      />
      <Card className="grid gap-4 p-4 sm:grid-cols-3 lg:grid-cols-4">
        {facts.map(([label, value]) => (
          <div key={label}>
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="text-sm font-medium">{value}</p>
          </div>
        ))}
      </Card>
      <ClassStudents section={c} />
      <ClassCourses section={c} />
      <ClassDialog open={editing} record={c} onClose={() => setEditing(false)} />
    </div>
  );
}
