'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DoorOpen, Plus, Trash2 } from 'lucide-react';
import { listRooms, createRoom, updateRoom, deleteRoom, type Room } from '@/lib/timetable-api';
import { PageHeading } from '@/components/page-heading';
import { ConfirmDialog, type Confirmation } from '@/components/data/confirm-dialog';
import { FormDialog } from '@/components/data/form-dialog';
import type { Field } from '@/lib/academics';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';

const ROOM_TYPES = ['CLASSROOM', 'LABORATORY', 'LECTURE_HALL', 'SEMINAR', 'CONFERENCE'];
const EQUIPMENT = ['PROJECTOR', 'WHITEBOARD', 'COMPUTERS', 'MICROPHONE', 'SMARTBOARD'];

function typeColor(t: string) {
  switch (t) {
    case 'LABORATORY':
      return 'default' as const;
    case 'LECTURE_HALL':
      return 'secondary' as const;
    case 'SEMINAR':
      return 'outline' as const;
    default:
      return 'default' as const;
  }
}

const EDIT_FIELDS: Field[] = [
  { name: 'name', label: 'Name', type: 'text', required: true },
  { name: 'building', label: 'Building', type: 'text' },
  { name: 'floor', label: 'Floor', type: 'text' },
  { name: 'capacity', label: 'Capacity', type: 'number', required: true },
  { name: 'type', label: 'Type', type: 'select', options: ROOM_TYPES, required: true },
  { name: 'active', label: 'Available for booking', type: 'boolean' },
];

export default function TimetableRoomsPage() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['timetable-rooms'], queryFn: listRooms });

  const [f, setF] = useState<Record<string, string | string[]>>({ code: '', name: '', capacity: '40', type: 'CLASSROOM', equipment: [] });
  const [feedback, setFeedback] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: () =>
      createRoom({
        code: f.code,
        name: f.name,
        building: (f.building as string) || undefined,
        floor: (f.floor as string) || undefined,
        capacity: Number(f.capacity || 40),
        type: f.type,
        equipment: f.equipment,
      }),
    onSuccess: () => {
      setFeedback('Room created.');
      setF({ code: '', name: '', capacity: '40', type: 'CLASSROOM', equipment: [] });
      qc.invalidateQueries({ queryKey: ['timetable-rooms'] });
    },
    onError: (e) => setFeedback((e as Error).message),
  });

  const [editing, setEditing] = useState<Room | null>(null);
  const [confirm, setConfirm] = useState<Confirmation | null>(null);
  const save = useMutation({
    mutationFn: (v: Record<string, unknown>) =>
      updateRoom(editing!.id, { ...v, capacity: Number(v.capacity) }),
    onSuccess: () => {
      setEditing(null);
      setFeedback('Room saved.');
      qc.invalidateQueries({ queryKey: ['timetable-rooms'] });
    },
  });

  const remove = useMutation({
    onSettled: () => setConfirm(null),
    mutationFn: deleteRoom,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['timetable-rooms'] }),
    onError: (e) => setFeedback((e as Error).message),
  });

  const toggleEquipment = (eq: string) => {
    const cur = f.equipment as string[];
    setF((p) => ({ ...p, equipment: cur.includes(eq) ? cur.filter((x) => x !== eq) : [...cur, eq] }));
  };

  return (
    <div className="space-y-6">
      <PageHeading
        title="Rooms"
        description="Lecture halls, laboratories and seminar rooms available for scheduling."
        backHref="/timetable"
        backLabel="Timetable"
      />

      {feedback ? <div className="rounded-md border border-primary/40 bg-primary/5 px-4 py-3 text-sm text-primary">{feedback}</div> : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Plus className="h-5 w-5" /> New room
          </CardTitle>
          <CardDescription>Register a teaching room.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <Label>Code</Label>
              <Input value={f.code} onChange={(e) => setF((p) => ({ ...p, code: e.target.value }))} placeholder="LH-101" />
            </div>
            <div className="space-y-1.5">
              <Label>Name</Label>
              <Input value={f.name} onChange={(e) => setF((p) => ({ ...p, name: e.target.value }))} placeholder="Main Lecture Hall" />
            </div>
            <div className="space-y-1.5">
              <Label>Building</Label>
              <Input value={(f.building as string) ?? ''} onChange={(e) => setF((p) => ({ ...p, building: e.target.value }))} placeholder="Block A" />
            </div>
            <div className="space-y-1.5">
              <Label>Floor</Label>
              <Input value={(f.floor as string) ?? ''} onChange={(e) => setF((p) => ({ ...p, floor: e.target.value }))} placeholder="1" />
            </div>
            <div className="space-y-1.5">
              <Label>Capacity</Label>
              <Input type="number" value={(f.capacity as string) ?? ''} onChange={(e) => setF((p) => ({ ...p, capacity: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label>Type</Label>
              <select
                value={(f.type as string) ?? 'CLASSROOM'}
                onChange={(e) => setF((p) => ({ ...p, type: e.target.value }))}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                {ROOM_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Equipment</Label>
              <div className="flex flex-wrap gap-2">
                {EQUIPMENT.map((eq) => (
                  <button
                    key={eq}
                    onClick={() => toggleEquipment(eq)}
                    className={`rounded-full border px-3 py-1 text-xs transition ${
                      (f.equipment as string[]).includes(eq) ? 'border-primary bg-primary/10 text-primary' : 'text-muted-foreground'
                    }`}
                  >
                    {eq}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-end">
              <Button onClick={() => create.mutate()} disabled={create.isPending || !f.code}>
                {create.isPending ? 'Saving…' : 'Add room'}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <DoorOpen className="h-5 w-5" /> Rooms
          </CardTitle>
          <CardDescription>{isLoading ? 'Loading…' : `${data?.meta.total ?? 0} rooms`}</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-12" />
              ))}
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Location</TableHead>
                  <TableHead>Capacity</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Equipment</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(data?.data ?? []).map((r: Room) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-mono text-xs font-medium">{r.code}</TableCell>
                    <TableCell>{r.name ?? '—'}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {[r.building, r.floor].filter(Boolean).join(' · ') || '—'}
                    </TableCell>
                    <TableCell>{r.capacity}</TableCell>
                    <TableCell>
                      <Badge variant={typeColor(r.type)}>{r.type}</Badge>
                    </TableCell>
                    <TableCell className="max-w-56">
                      <div className="flex flex-wrap gap-1">
                        {(r.equipment ?? []).map((e) => (
                          <span key={e} className="rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                            {e}
                          </span>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="sm" onClick={() => { save.reset(); setEditing(r); }}>
                          Edit
                        </Button>
                        <Button variant="ghost" size="sm" className="text-destructive" aria-label={`Delete ${r.code}`}
                          onClick={() =>
                            setConfirm({
                              title: `Delete room ${r.code}?`,
                              description: 'Rooms that have classes cannot be deleted. Mark them inactive instead.',
                              confirmLabel: 'Delete',
                              destructive: true,
                              run: () => remove.mutate(r.id),
                            })
                          }>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      <FormDialog
        open={Boolean(editing)}
        title={`Edit room ${editing?.code ?? ''}`}
        fields={EDIT_FIELDS}
        record={editing as unknown as Record<string, unknown> & { id: string }}
        pending={save.isPending}
        error={save.isError ? (save.error as Error).message : null}
        onClose={() => setEditing(null)}
        onSubmit={(v) => save.mutate(v)}
      />
      <ConfirmDialog request={confirm} pending={remove.isPending} onClose={() => setConfirm(null)} />
    </div>
  );
}