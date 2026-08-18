'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Send, Star } from 'lucide-react';
import {
  approvePerformance,
  createPerformance,
  listEmployees,
  listPerformance,
  submitPerformance,
  updatePerformance,
  type PerformanceRating,
  type PerformanceReview,
} from '@/lib/hr-api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { StatusBadge, CardShell, TableShell, TitleCase, selectCls } from './shared';
import { TableRow, TableCell } from '@/components/ui/table';

const RATINGS: PerformanceRating[] = ['EXCELLENT', 'GOOD', 'SATISFACTORY', 'NEEDS_IMPROVEMENT', 'UNSATISFACTORY'];

export function PerformanceTab() {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: ['hr-performance'] });

  const reviews = useQuery({ queryKey: ['hr-performance'], queryFn: () => listPerformance() });
  const employees = useQuery({ queryKey: ['hr-employees'], queryFn: () => listEmployees({ active: 'true' }) });

  const [employeeId, setEmployeeId] = useState('');
  const [period, setPeriod] = useState('');
  const [rating, setRating] = useState<PerformanceRating>('GOOD');
  const [score, setScore] = useState('');
  const [achievements, setAchievements] = useState('');
  const [improvements, setImprovements] = useState('');

  const add = useMutation({
    mutationFn: () =>
      createPerformance({
        employeeId,
        period,
        rating,
        score: score ? Number(score) : undefined,
        achievements: achievements || undefined,
        improvements: improvements || undefined,
      }),
    onSuccess: () => {
      setEmployeeId('');
      setPeriod('');
      setRating('GOOD');
      setScore('');
      setAchievements('');
      setImprovements('');
      invalidate();
    },
  });

  const submit = useMutation({ mutationFn: submitPerformance, onSuccess: invalidate });
  const approve = useMutation({ mutationFn: approvePerformance, onSuccess: invalidate });

  return (
    <div className="space-y-6">
      <CardShell title="New performance review" description="Rate an employee for a review period." icon={<Star className="h-5 w-5" />}>
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Employee</Label>
              <select className={selectCls} value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
                <option value="">Select employee…</option>
                {(employees.data ?? []).map((e) => (
                  <option key={e.id} value={e.id}>{e.firstName} {e.lastName} ({e.employeeId})</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Period</Label>
              <Input placeholder="2026-H2" value={period} onChange={(e) => setPeriod(e.target.value)} />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Rating</Label>
              <select className={selectCls} value={rating} onChange={(e) => setRating(e.target.value as PerformanceRating)}>
                {RATINGS.map((r) => <option key={r} value={r}>{TitleCase(r)}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Score (0–100)</Label>
              <Input type="number" min="0" max="100" placeholder="85" value={score} onChange={(e) => setScore(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Achievements</Label>
            <Input value={achievements} onChange={(e) => setAchievements(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Improvements</Label>
            <Input value={improvements} onChange={(e) => setImprovements(e.target.value)} />
          </div>
          <Button size="sm" onClick={() => add.mutate()} disabled={add.isPending || !employeeId || !period}>
            {add.isPending ? 'Saving…' : 'Create review'}
          </Button>
          {add.isError ? <p className="text-sm text-destructive">{(add.error as Error).message}</p> : null}
        </div>
      </CardShell>

      <CardShell title="Reviews" icon={<Star className="h-5 w-5" />}>
        <div className="overflow-x-auto">
          <TableShell loading={reviews.isLoading} error={reviews.error as Error} headers={['Employee', 'Period', 'Rating', 'Score', 'Achievements', 'Status', 'Actions']}>
            {(reviews.data ?? []).map((r: PerformanceReview) => (
              <TableRow key={r.id}>
                <TableCell className="text-sm">
                  <div className="font-medium">{r.employee.firstName} {r.employee.lastName}</div>
                  <div className="text-xs text-muted-foreground">{r.employee.designation ?? r.employee.employeeId}</div>
                </TableCell>
                <TableCell className="text-sm">{r.period}</TableCell>
                <TableCell className="text-sm font-medium">{TitleCase(r.rating)}</TableCell>
                <TableCell className="text-sm">{r.score != null ? `${r.score}` : '—'}</TableCell>
                <TableCell className="max-w-xs truncate text-sm text-muted-foreground">{r.achievements ?? '—'}</TableCell>
                <TableCell><StatusBadge status={r.status} /></TableCell>
                <TableCell>
                  <div className="flex items-center gap-1">
                    {r.status === 'DRAFT' && (
                      <Button variant="outline" size="sm" onClick={() => submit.mutate(r.id)} disabled={submit.isPending}>
                        <Send className="h-4 w-4" /> Submit
                      </Button>
                    )}
                    {r.status === 'SUBMITTED' && (
                      <Button variant="outline" size="sm" onClick={() => approve.mutate(r.id)} disabled={approve.isPending}>
                        <CheckCircle2 className="h-4 w-4" /> Approve
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableShell>
        </div>
      </CardShell>
    </div>
  );
}
