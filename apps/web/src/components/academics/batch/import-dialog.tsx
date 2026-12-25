'use client';

import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { MembershipDialogProps } from './add-students-dialog';
import { classLabel, openClasses, selectCls } from './types';

interface Result {
  assigned: number;
  skipped: { studentId: string; reason: string }[];
}

/** Student numbers from pasted text or the first column of a CSV file. */
const numbers = (text: string) =>
  text
    .split(/\r?\n/)
    .map((line) => line.split(/[,;\t]/)[0].trim().replace(/^"|"$/g, ''))
    .filter((v) => v && !/^student\s*(id|number|no\.?)?$/i.test(v));

export function ImportDialog({ batchId, sections, open, onClose, onDone }: MembershipDialogProps) {
  const [text, setText] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    if (!open) return;
    setText('');
    setSectionId('');
    setResult(null);
  }, [open]);

  const run = useMutation({
    mutationFn: () =>
      api<Result>(`/api/v1/academics/batches/${batchId}/import`, {
        method: 'POST',
        body: { studentNumbers: numbers(text), sectionId: sectionId || undefined },
      }),
    onSuccess: (r) => {
      setResult(r);
      toast.success(`${r.assigned} student(s) imported`);
      onDone();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Import students</DialogTitle>
          <DialogDescription>
            Assigns existing student records to this batch. Paste one student number per line, or choose a CSV file whose
            first column holds the numbers.
          </DialogDescription>
        </DialogHeader>
        {result ? (
          <div className="space-y-2 text-sm">
            <p>
              <strong>{result.assigned}</strong> assigned, <strong>{result.skipped.length}</strong> skipped.
            </p>
            {result.skipped.length > 0 && (
              <ul className="max-h-64 overflow-y-auto rounded-md border">
                {result.skipped.map((s) => (
                  <li key={s.studentId} className="flex justify-between gap-3 border-b px-3 py-2 last:border-0">
                    <span>{s.studentId}</span>
                    <span className="text-muted-foreground">{s.reason}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <>
            <input
              type="file"
              accept=".csv,.txt,text/csv,text/plain"
              aria-label="CSV file"
              className="text-sm"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void file.text().then(setText);
              }}
            />
            <Textarea
              aria-label="Student numbers"
              rows={8}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={'STU-2026-0001\nSTU-2026-0002'}
            />
            <select aria-label="Class" className={selectCls} value={sectionId} onChange={(e) => setSectionId(e.target.value)}>
              <option value="">No class yet</option>
              {openClasses(sections).map((s) => (
                <option key={s.id} value={s.id}>
                  {classLabel(s)}
                </option>
              ))}
            </select>
          </>
        )}
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>
            {result ? 'Close' : 'Cancel'}
          </Button>
          {!result && (
            <Button disabled={!numbers(text).length || run.isPending} onClick={() => run.mutate()}>
              {run.isPending ? 'Importing…' : `Import ${numbers(text).length || ''} number(s)`}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
