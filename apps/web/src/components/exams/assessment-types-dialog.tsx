'use client';

import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export interface AssessmentType {
  id: string;
  key: string;
  label: string;
  weight: number;
  active: boolean;
  system: boolean;
  /** Assessments and the final exam always stay in use. */
  required: boolean;
  /** Marks already entered. A type with marks can be switched off, not removed. */
  marks: number;
}

export interface AssessmentTypes {
  components: AssessmentType[];
  total: number;
  supplementaryCap: number | null;
}

interface Row {
  id?: string;
  label: string;
  weight: string;
  active: boolean;
  system: boolean;
  required: boolean;
  marks: number;
}

export interface TypesPayload {
  components: { id?: string; label: string; weight: number; active: boolean }[];
  supplementaryCap: number | null;
}

/** Add, rename, reweight, switch off or remove the parts every subject is marked in. */
export function AssessmentTypesDialog({
  open,
  data,
  pending,
  error,
  onClose,
  onSave,
}: {
  open: boolean;
  data: AssessmentTypes | undefined;
  pending: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (payload: TypesPayload) => void;
}) {
  const [rows, setRows] = useState<Row[]>([]);
  const [cap, setCap] = useState('');

  useEffect(() => {
    if (!open || !data) return;
    setRows(data.components.map((c) => ({ ...c, weight: String(c.weight) })));
    setCap(data.supplementaryCap === null ? '' : String(data.supplementaryCap));
  }, [open, data]);

  const change = (index: number, patch: Partial<Row>) =>
    setRows((all) => all.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  const total = rows.filter((r) => r.active).reduce((n, r) => n + (Number(r.weight) || 0), 0);
  const names = rows.map((r) => r.label.trim().toLowerCase());
  const problem =
    rows.some((r) => !r.label.trim()) ? 'Every type needs a name.'
    : names.some((n, i) => names.indexOf(n) !== i) ? 'Two types have the same name.'
    : rows.some((r) => r.active && !(Number(r.weight) >= 1)) ? 'Each type in use needs at least 1 mark.'
    : total !== 100 ? `The types in use add up to ${total}. They must add up to 100.`
    : null;

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Assessment types</DialogTitle>
          <DialogDescription>
            Every subject is marked in the types switched on here, and together they are worth 100.
            A change applies to marks entered from now on. Results already submitted keep the marks they hold.
          </DialogDescription>
        </DialogHeader>

        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (problem || pending) return;
            onSave({
              components: rows.map((r) => ({
                id: r.id,
                label: r.label.trim(),
                weight: r.active ? Number(r.weight) : Number(r.weight) || 0,
                active: r.active,
              })),
              supplementaryCap: cap === '' ? null : Number(cap),
            });
          }}
        >
          <div className="space-y-2">
            <div className="hidden grid-cols-[1fr_6rem_5rem_2.5rem] gap-2 text-xs text-muted-foreground sm:grid">
              <span>Name</span>
              <span>Marks</span>
              <span>In use</span>
              <span />
            </div>
            {rows.map((r, i) => (
              <div key={r.id ?? `new-${i}`} className="grid grid-cols-[1fr_6rem_auto_2.5rem] items-center gap-2">
                <div>
                  <Input
                    value={r.label}
                    aria-label="Name"
                    maxLength={40}
                    onChange={(e) => change(i, { label: e.target.value })}
                  />
                  {(r.system || r.marks > 0) && (
                    <span className="text-xs text-muted-foreground">
                      {r.required ? 'Always in use' : r.system ? 'Part of the system' : `${r.marks} mark(s) entered`}
                    </span>
                  )}
                </div>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  step={1}
                  value={r.weight}
                  aria-label={`Marks for ${r.label || 'new type'}`}
                  onChange={(e) => change(i, { weight: e.target.value })}
                />
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-input"
                  checked={r.active}
                  disabled={r.required}
                  aria-label={`${r.label || 'New type'} in use`}
                  onChange={(e) => change(i, { active: e.target.checked })}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove ${r.label || 'new type'}`}
                  title={
                    r.required || r.system
                      ? 'Part of the system. Switch it off instead.'
                      : r.marks > 0
                        ? 'It has marks. Switch it off instead.'
                        : 'Remove'
                  }
                  disabled={r.required || r.system || r.marks > 0}
                  onClick={() => setRows((all) => all.filter((_, n) => n !== i))}
                >
                  <Trash2 />
                </Button>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setRows((all) => [...all, { label: '', weight: '0', active: true, system: false, required: false, marks: 0 }])
              }
            >
              <Plus /> Add type
            </Button>
          </div>

          <p className={`text-sm ${problem ? 'text-destructive' : 'text-muted-foreground'}`}>
            In use: {total} of 100 marks{problem ? `. ${problem}` : ''}
          </p>

          <div className="max-w-sm space-y-1.5">
            <Label htmlFor="supplementaryCap">Highest total after a supplementary exam (blank: no limit)</Label>
            <Input
              id="supplementaryCap"
              type="number"
              min={0}
              max={100}
              value={cap}
              onChange={(e) => setCap(e.target.value)}
            />
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={Boolean(problem) || pending}>{pending ? 'Saving…' : 'Save'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
