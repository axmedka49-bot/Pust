'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { saveTimetablePolicy, timetablePolicy, type TimetablePolicy } from '@/lib/timetable-api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function RulesDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const policy = useQuery({ queryKey: ['timetable-policy'], queryFn: timetablePolicy, enabled: open });
  const [form, setForm] = useState<TimetablePolicy | null>(null);
  useEffect(() => {
    if (!open || !policy.data) return setForm(null);
    const p = policy.data;
    setForm({
      enforceRoomCapacity: p.enforceRoomCapacity,
      enforceLecturerAvailability: p.enforceLecturerAvailability,
      dayStart: p.dayStart,
      dayEnd: p.dayEnd,
      sessionMinutes: p.sessionMinutes,
      teachingDays: p.teachingDays,
    });
  }, [open, policy.data]);

  const save = useMutation({
    mutationFn: () => saveTimetablePolicy(form!),
    onSuccess: () => {
      toast.success('Timetable rules saved');
      qc.invalidateQueries({ queryKey: ['timetable-policy'] });
      qc.invalidateQueries({ queryKey: ['timetable-weekly'] });
      onClose();
    },
  });
  const change = (next: Partial<TimetablePolicy>) => setForm((f) => f && { ...f, ...next });

  return (
    <Dialog open={open && Boolean(form)} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Timetable rules</DialogTitle>
          <DialogDescription>Used when booking classes and by auto-scheduling.</DialogDescription>
        </DialogHeader>
        {form && (
          <form className="space-y-4 text-sm" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={form.enforceRoomCapacity}
                onChange={(e) => change({ enforceRoomCapacity: e.target.checked })} />
              Refuse rooms too small for the students
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={form.enforceLecturerAvailability}
                onChange={(e) => change({ enforceLecturerAvailability: e.target.checked })} />
              Refuse classes outside a lecturer&apos;s availability
            </label>
            <fieldset>
              <legend className="mb-1 font-medium">Teaching days</legend>
              <div className="flex flex-wrap gap-3">
                {DAYS.map((d, i) => (
                  <label key={d} className="flex items-center gap-1">
                    <input type="checkbox" checked={form.teachingDays.includes(i + 1)}
                      onChange={(e) =>
                        change({
                          teachingDays: e.target.checked
                            ? [...form.teachingDays, i + 1].sort()
                            : form.teachingDays.filter((x) => x !== i + 1),
                        })
                      } />
                    {d}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="grid grid-cols-3 gap-3">
              <label className="space-y-1">
                <span>Day starts</span>
                <Input type="time" required value={form.dayStart} onChange={(e) => change({ dayStart: e.target.value })} />
              </label>
              <label className="space-y-1">
                <span>Day ends</span>
                <Input type="time" required value={form.dayEnd} onChange={(e) => change({ dayEnd: e.target.value })} />
              </label>
              <label className="space-y-1">
                <span>Class minutes</span>
                <Input type="number" required min={15} max={480} value={form.sessionMinutes}
                  onChange={(e) => change({ sessionMinutes: Number(e.target.value) })} />
              </label>
            </div>
            {save.isError && <p className="text-destructive" role="alert">{(save.error as Error).message}</p>}
            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
              <Button type="submit" disabled={save.isPending || !form.teachingDays.length}>
                {save.isPending ? 'Saving…' : 'Save'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
