'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LayoutTemplate, Plus, Save, Trash2, Power } from 'lucide-react';
import {
  listExamTemplates,
  createExamTemplate,
  updateExamTemplate,
  deleteExamTemplate,
  type ExamTemplate,
  type ExamType,
} from '@/lib/exams-api';
import { PageHeading } from '@/components/page-heading';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

const TYPE_META: Record<ExamType, { label: string; defaultMax: number; defaultWeight?: number }> = {
  CONTINUOUS_ASSESSMENT: { label: 'Continuous assessment', defaultMax: 100, defaultWeight: 15 },
  MIDTERM: { label: 'Midterm', defaultMax: 50, defaultWeight: 20 },
  FINAL: { label: 'Final', defaultMax: 100, defaultWeight: 50 },
  PRACTICAL: { label: 'Practical', defaultMax: 50, defaultWeight: 15 },
  CAT: { label: 'CAT', defaultMax: 30, defaultWeight: 10 },
  ATTENDANCE: { label: 'Attendance', defaultMax: 5, defaultWeight: 5 },
};

const ALL_TYPES = Object.keys(TYPE_META) as ExamType[];

function TemplateRowView({ t, onEdit, onToggle, onDelete }: { t: ExamTemplate; onEdit: () => void; onToggle: () => void; onDelete: () => void }) {
  return (
    <TableRow>
      <TableCell className="font-medium">{t.label}</TableCell>
      <TableCell>
        <Badge variant="outline">{t.type}</Badge>
      </TableCell>
      <TableCell>{t.maxMarks}</TableCell>
      <TableCell>{t.weightPct ?? 0}%</TableCell>
      <TableCell>{t.examsCount}</TableCell>
      <TableCell>
        {t.active ? <Badge>Active</Badge> : <Badge variant="outline">Inactive</Badge>}
      </TableCell>
      <TableCell>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" onClick={onToggle} title={t.active ? 'Deactivate' : 'Activate'}>
            <Power className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="sm" onClick={onEdit} title="Edit" disabled={!t.active}>
            <Save className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="sm" onClick={onDelete} title="Deactivate" disabled={!t.active}>
            <Trash2 className="h-4 w-4 text-destructive" />
          </Button>
        </div>
      </TableCell>
    </TableRow>
  );
}

function TemplateRowEdit({ t, onCancel, onSave }: { t: ExamTemplate; onCancel: () => void; onSave: (data: Partial<{ label: string; description: string; maxMarks: number; weightPct: number; active: boolean }>) => void }) {
  const [label, setLabel] = useState(t.label);
  const [maxMarks, setMaxMarks] = useState(String(t.maxMarks));
  const [weight, setWeight] = useState(t.weightPct !== null && t.weightPct !== undefined ? String(t.weightPct) : '');
  return (
    <TableRow>
      <TableCell>
        <Input value={label} onChange={(e) => setLabel(e.target.value)} className="h-8" />
      </TableCell>
      <TableCell>
        <Badge variant="outline">{t.type}</Badge>
      </TableCell>
      <TableCell>
        <Input
          type="number"
          min={1}
          value={maxMarks}
          onChange={(e) => setMaxMarks(e.target.value)}
          className="h-8 w-24"
        />
      </TableCell>
      <TableCell>
        <Input
          type="number"
          min={0}
          max={100}
          value={weight}
          placeholder="0"
          onChange={(e) => setWeight(e.target.value)}
          className="h-8 w-24"
        />
      </TableCell>
      <TableCell>{t.examsCount}</TableCell>
      <TableCell>
        {t.active ? <Badge>Active</Badge> : <Badge variant="outline">Inactive</Badge>}
      </TableCell>
      <TableCell>
        <div className="flex items-center gap-1">
          <Button variant="outline" size="sm" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            size="sm"
            onClick={() =>
              onSave({
                label,
                maxMarks: maxMarks === '' ? undefined : Number(maxMarks),
                weightPct: weight === '' ? undefined : Number(weight),
              })
            }
          >
            Save
          </Button>
        </div>
      </TableCell>
    </TableRow>
  );
}

export default function ExamTemplatesPage() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['exam-templates'], queryFn: listExamTemplates });

  const [editingId, setEditingId] = useState<string | null>(null);
  const [newType, setNewType] = useState<ExamType | ''>('CAT');

  const templates = data?.data ?? [];
  const existingTypes = new Set(templates.map((t) => t.type));
  const availableTypes = ALL_TYPES.filter((t) => !existingTypes.has(t));

  const refresh = (extra?: string[]) => {
    qc.invalidateQueries({ queryKey: ['exam-templates'] });
    if (extra) for (const k of extra) qc.invalidateQueries({ queryKey: [k] });
  };

  const update = useMutation({
    mutationFn: (args: { id: string; payload: Partial<{ label: string; description: string; maxMarks: number; weightPct: number; active: boolean }> }) =>
      updateExamTemplate(args.id, args.payload),
    onSuccess: () => {
      setEditingId(null);
      refresh();
    },
  });

  const toggle = useMutation({
    mutationFn: (args: { id: string; active: boolean }) => updateExamTemplate(args.id, { active: args.active }),
    onSuccess: () => refresh(),
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteExamTemplate(id),
    onSuccess: () => refresh(),
  });

  const create = useMutation({
    mutationFn: (payload: { type: ExamType; label: string; maxMarks: number; weightPct?: number }) =>
      createExamTemplate(payload),
    onSuccess: () => refresh(),
  });

  return (
    <div className="space-y-6">
      <PageHeading
        title="Exam Types"
        description="Standard exam templates shared across all faculties. Lecturers use these to enter marks; max marks are copied onto any exams that use a template."
        backHref="/exams"
        backLabel="Examinations"
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <LayoutTemplate className="h-5 w-5" /> Templates
          </CardTitle>
          <CardDescription>
            Update a template and the change propagates to existing exams of that type. Deactivating hides a template from lecturers.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-10" />
              ))}
            </div>
          ) : templates.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No exam templates yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Label</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="w-24">Max marks</TableHead>
                  <TableHead className="w-24">Weight</TableHead>
                  <TableHead>Exams</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-48">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {templates.map((t) =>
                  editingId === t.id ? (
                    <TemplateRowEdit
                      key={t.id}
                      t={t}
                      onCancel={() => setEditingId(null)}
                      onSave={(payload) => update.mutate({ id: t.id, payload })}
                    />
                  ) : (
                    <TemplateRowView
                      key={t.id}
                      t={t}
                      onEdit={() => setEditingId(t.id)}
                      onToggle={() => toggle.mutate({ id: t.id, active: !t.active })}
                      onDelete={() => {
                        if (window.confirm(`Deactivate "${t.label}"? Existing exams keep their marks.`)) {
                          remove.mutate(t.id);
                        }
                      }}
                    />
                  ),
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Add template</CardTitle>
          <CardDescription>Create a standard exam type for lecturers to use.</CardDescription>
        </CardHeader>
        <CardContent>
          {availableTypes.length === 0 ? (
            <p className="text-sm text-muted-foreground">All standard exam types are already covered.</p>
          ) : (
            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-1.5">
                <Label>Type</Label>
                <select
                  value={newType}
                  onChange={(e) => setNewType(e.target.value as ExamType)}
                  className="h-9 min-w-48 rounded-md border border-input bg-background px-3 text-sm"
                >
                  {availableTypes.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <Button
                onClick={() => {
                  const meta = TYPE_META[newType as ExamType];
                  create.mutate({
                    type: newType as ExamType,
                    label: meta.label,
                    maxMarks: meta.defaultMax,
                    weightPct: meta.defaultWeight,
                  });
                  setNewType(availableTypes[0] ?? '');
                }}
                disabled={!newType || create.isPending}
              >
                <Plus className="mr-2 h-4 w-4" /> Create {newType ? TYPE_META[newType].label : ''}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}