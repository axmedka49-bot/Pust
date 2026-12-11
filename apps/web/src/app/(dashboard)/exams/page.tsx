'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Settings2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import type { Field, Row } from '@/lib/academics';
import { areaOptions } from '@/lib/area';
import { useCanEditMarks } from '@/lib/use-can-edit-marks';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { FormDialog } from '@/components/data/form-dialog';
import { EmptyState, ErrorState, LoadingState } from '@/components/data/states';
import { MarkSheet } from '@/components/exams/mark-sheet';

interface Subject {
  id: string;
  code: string;
  title: string;
  students: number;
  incomplete: number;
  draft: number;
  submitted: number;
  approved: number;
  published: number;
  changes: number;
}

const URL = '/api/v1/exams/sheets';
const FIELDS: Field[] = [
  { name: 'assessment', label: 'Assessments', type: 'number', required: true },
  { name: 'midterm', label: 'Mid-term', type: 'number', required: true },
  { name: 'final', label: 'Final exam', type: 'number', required: true },
  { name: 'supplementaryCap', label: 'Highest total after a supplementary (blank: no limit)', type: 'number' },
];

export default function MarksPage() {
  const qc = useQueryClient();
  const [chosen, setChosen] = useState<string | null>(null);
  const [courseId, setCourseId] = useState('');
  const [editingWeights, setEditingWeights] = useState(false);

  const canEdit = useCanEditMarks();
  const semesters = useQuery(areaOptions).data?.semesters;
  // Until a choice is made, show the active semester.
  const semesterId = chosen ?? semesters?.find((s) => s.status === 'ACTIVE')?.id ?? '';
  const subjects = useQuery({
    queryKey: ['mark-subjects', semesterId],
    queryFn: () => api<Subject[]>(`${URL}?semesterId=${semesterId}`),
    enabled: Boolean(semesterId),
  });
  const weights = useQuery({ queryKey: ['mark-distribution'], queryFn: () => api<Row>(`${URL}/distribution`) });
  const saveWeights = useMutation({
    mutationFn: (v: Row) =>
      api(`${URL}/distribution`, {
        method: 'PUT',
        body: {
          assessment: Number(v.assessment),
          midterm: Number(v.midterm),
          final: Number(v.final),
          supplementaryCap: v.supplementaryCap === '' ? null : Number(v.supplementaryCap),
        },
      }),
    onSuccess: () => {
      toast.success('Mark distribution saved');
      setEditingWeights(false);
      qc.invalidateQueries({ queryKey: ['mark-distribution'] });
      qc.invalidateQueries({ queryKey: ['mark-sheet'] });
    },
  });
  const w = weights.data;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Marks and results</h1>
          <p className="text-sm text-muted-foreground">
            {w ? `Every subject: assessments ${w.assessment}, mid-term ${w.midterm}, final exam ${w.final}. Total 100.` : ' '}
          </p>
        </div>
        {canEdit && (
          <Button variant="outline" onClick={() => { saveWeights.reset(); setEditingWeights(true); }} disabled={!w}>
            <Settings2 /> Mark distribution
          </Button>
        )}
      </div>

      <label className="block max-w-xs space-y-1 text-sm">
        <span className="text-muted-foreground">Semester</span>
        <select className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={semesterId}
          onChange={(e) => { setChosen(e.target.value); setCourseId(''); }}>
          <option value="">Select a semester</option>
          {semesters?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </label>

      {courseId && semesterId ? (
        <MarkSheet courseId={courseId} semesterId={semesterId} onBack={() => setCourseId('')} />
      ) : (
        <Card className="overflow-hidden">
          {!semesterId ? (
            <EmptyState message="Select a semester to see its subjects." />
          ) : subjects.isLoading ? (
            <LoadingState />
          ) : subjects.isError ? (
            <ErrorState error={subjects.error} onRetry={() => subjects.refetch()} />
          ) : !subjects.data?.length ? (
            <EmptyState message="No students are registered for any subject in this semester." />
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead>Subject</TableHead>
                  <TableHead>Students</TableHead>
                  <TableHead>Progress</TableHead>
                  <TableHead><span className="sr-only">Actions</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {subjects.data.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell>
                      {s.code}
                      <span className="block text-xs text-muted-foreground">{s.title}</span>
                    </TableCell>
                    <TableCell>{s.students}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {[
                        s.incomplete && `${s.incomplete} to enter`,
                        s.draft && `${s.draft} draft`,
                        s.submitted && `${s.submitted} waiting for approval`,
                        s.approved && `${s.approved} approved`,
                        s.published && `${s.published} published`,
                        s.changes && `${s.changes} change(s) waiting for approval`,
                      ].filter(Boolean).join(', ')}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="outline" onClick={() => setCourseId(s.id)}>Open</Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
      )}

      <FormDialog
        open={editingWeights}
        title="Mark distribution (must total 100)"
        fields={FIELDS}
        record={(w ?? null) as (Row & { id: string }) | null}
        pending={saveWeights.isPending}
        error={saveWeights.isError ? (saveWeights.error as Error).message : null}
        onClose={() => setEditingWeights(false)}
        onSubmit={(v) => saveWeights.mutate(v)}
      />
    </div>
  );
}
