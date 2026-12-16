'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

interface Values {
  assessment: number;
  midterm: number;
  final: number;
  /** Every part by key. Changes made before assessment types were configurable do not have it. */
  parts?: Record<string, number>;
  total: number;
  grade: string | null;
}

export interface ResultChange {
  id: string;
  student: string;
  kind: 'CORRECTION' | 'SUPPLEMENTARY';
  status: 'PENDING' | 'APPLIED' | 'REJECTED';
  reason: string;
  examDate: string | null;
  previous: Values;
  proposed: Values;
  requestedBy: string | null;
  decidedBy: string | null;
}

const KIND = { CORRECTION: 'Correction', SUPPLEMENTARY: 'Supplementary exam' };
const STATUS = { PENDING: 'Waiting for approval', APPLIED: 'Approved', REJECTED: 'Rejected' };

const summary = (v: Values, labels: Record<string, string>) => {
  const parts = v.parts ?? { assessment: v.assessment, midterm: v.midterm, final: v.final };
  const shown = Object.entries(parts).map(([key, value]) => (labels[key] ? `${labels[key]} ${value}` : `${value}`));
  return `${shown.join(' + ')} = ${v.total} (${v.grade ?? '—'})`;
};

/** Every requested change to this subject's published results, newest first. */
export function ResultChanges({
  changes,
  labels,
  pending,
  onDecide,
}: {
  changes: ResultChange[];
  labels: Record<string, string>;
  pending: boolean;
  onDecide: (change: ResultChange, decision: 'approve' | 'reject') => void;
}) {
  if (!changes.length) return null;
  return (
    <Card className="overflow-hidden">
      <h3 className="border-b p-3 font-medium">Changes to published results</h3>
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/50">
            <TableHead>Student</TableHead>
            <TableHead>Change</TableHead>
            <TableHead>Before</TableHead>
            <TableHead>Requested</TableHead>
            <TableHead>Status</TableHead>
            <TableHead><span className="sr-only">Actions</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {changes.map((c) => (
            <TableRow key={c.id}>
              <TableCell>{c.student}</TableCell>
              <TableCell>
                {KIND[c.kind]}
                {c.examDate && ` (${c.examDate})`}
                <span className="block text-xs text-muted-foreground">{c.reason}</span>
              </TableCell>
              <TableCell className="text-sm">
                {summary(c.previous, labels)}
                <span className="block font-medium">to {summary(c.proposed, labels)}</span>
              </TableCell>
              <TableCell className="text-sm">{c.requestedBy ?? '—'}</TableCell>
              <TableCell>
                <Badge variant={c.status === 'PENDING' ? 'secondary' : c.status === 'APPLIED' ? 'default' : 'outline'}>
                  {STATUS[c.status]}
                </Badge>
                {c.decidedBy && <span className="block text-xs text-muted-foreground">{c.decidedBy}</span>}
              </TableCell>
              <TableCell className="text-right">
                {c.status === 'PENDING' && (
                  <div className="flex justify-end gap-2">
                    <Button size="sm" disabled={pending} onClick={() => onDecide(c, 'approve')}>Approve</Button>
                    <Button size="sm" variant="outline" disabled={pending} onClick={() => onDecide(c, 'reject')}>
                      Reject
                    </Button>
                  </div>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}
