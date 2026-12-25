'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { EmptyState } from '@/components/data/states';
import { ClassDialog } from '@/components/academics/classes/class-dialog';
import type { Section } from './types';

export function SectionsCard({ batchId, sections, closed }: { batchId: string; sections: Section[]; closed: boolean }) {
  const [creating, setCreating] = useState(false);

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between border-b p-3">
        <h2 className="font-semibold">Classes</h2>
        {!closed && (
          <Button size="sm" variant="outline" onClick={() => setCreating(true)}>
            <Plus /> New class
          </Button>
        )}
      </div>
      {!sections.length ? (
        <EmptyState message="This batch has no classes." />
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50">
              <TableHead>Class</TableHead>
              <TableHead>Semester</TableHead>
              <TableHead>Students</TableHead>
              <TableHead>Capacity</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sections.map((s) => (
              <TableRow key={s.id}>
                <TableCell>
                  <Link href={`/academics/classes/${s.id}`} className="font-medium text-primary hover:underline">
                    {s.name}
                  </Link>
                </TableCell>
                <TableCell>{s.semester?.name ?? 'Not set'}</TableCell>
                <TableCell>{s._count.members}</TableCell>
                <TableCell>{s.capacity ?? 'No limit'}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <ClassDialog open={creating} record={null} batchId={batchId} onClose={() => setCreating(false)} />
    </Card>
  );
}
