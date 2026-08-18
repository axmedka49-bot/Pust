'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DoorOpen, Plus, Trash2 } from 'lucide-react';
import { listRooms, createRoom, deleteRoom, type Room } from '@/lib/timetable-api';
import { PageHeading } from '@/components/page-heading';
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

  const remove = useMutation({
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
                      <Button variant="ghost" size="sm" className="text-destructive" onClick={() => remove.mutate(r.id)} disabled={remove.isPending}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}