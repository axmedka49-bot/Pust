'use client';

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { assetList, humanize, type Field, type Row } from '@/lib/academics';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

const selectCls = 'h-9 w-full rounded-md border border-input bg-background px-3 text-sm';

function initialValues(fields: Field[], record: Row | null): Row {
  return Object.fromEntries(
    fields.map((f) => {
      const value = record ? record[f.name] : f.initial;
      if (f.type === 'boolean') return [f.name, Boolean(value)];
      if (f.type === 'date' && value) return [f.name, String(value).slice(0, 10)];
      return [f.name, value ?? ''];
    }),
  );
}

function RemoteSelect({ field, value, onChange }: { field: Field; value: string; onChange: (v: string) => void }) {
  const options = useQuery({
    queryKey: ['academics-refs', field.optionsFrom],
    queryFn: () => assetList(field.optionsFrom!),
  });
  return (
    <select
      id={field.name}
      required={field.required}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={selectCls}
    >
      <option value="">{options.isLoading ? 'Loading…' : options.isError ? 'Could not load' : 'Select…'}</option>
      {(options.data ?? []).map((o) => (
        <option key={o.id} value={o.id}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function FormDialog({
  open,
  title,
  fields,
  record,
  pending,
  error,
  onClose,
  onSubmit,
}: {
  open: boolean;
  title: string;
  fields: Field[];
  record: Row | null;
  pending: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (values: Row) => void;
}) {
  const [values, setValues] = useState<Row>({});
  useEffect(() => {
    if (open) setValues(initialValues(fields, record));
  }, [open, fields, record]);

  const set = (name: string, value: unknown) => setValues((v) => ({ ...v, [name]: value }));

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>Fields marked * are required.</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!pending) onSubmit(values);
          }}
          className="space-y-4"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            {fields.map((f) => (
              <div key={f.name} className={f.type === 'textarea' ? 'space-y-1.5 sm:col-span-2' : 'space-y-1.5'}>
                <Label htmlFor={f.name}>
                  {f.label}
                  {f.required && <span className="text-destructive"> *</span>}
                </Label>
                {f.type === 'boolean' ? (
                  <input
                    id={f.name}
                    type="checkbox"
                    checked={Boolean(values[f.name])}
                    onChange={(e) => set(f.name, e.target.checked)}
                    className="block h-4 w-4 rounded border-input"
                  />
                ) : f.type === 'textarea' ? (
                  <Textarea id={f.name} value={values[f.name] ?? ''} onChange={(e) => set(f.name, e.target.value)} />
                ) : f.type === 'select' && f.optionsFrom ? (
                  <RemoteSelect field={f} value={values[f.name] ?? ''} onChange={(v) => set(f.name, v)} />
                ) : f.type === 'select' ? (
                  <select
                    id={f.name}
                    required={f.required}
                    value={values[f.name] ?? ''}
                    onChange={(e) => set(f.name, e.target.value)}
                    className={selectCls}
                  >
                    <option value="">Select…</option>
                    {f.options?.map((o) => (
                      <option key={o} value={o}>
                        {humanize(o)}
                      </option>
                    ))}
                  </select>
                ) : (
                  <Input
                    id={f.name}
                    required={f.required}
                    type={f.type}
                    step={f.type === 'number' ? 'any' : undefined}
                    value={values[f.name] ?? ''}
                    onChange={(e) => set(f.name, e.target.value)}
                  />
                )}
              </div>
            ))}
          </div>
          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? 'Saving…' : 'Save'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
