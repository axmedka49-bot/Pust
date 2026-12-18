'use client';

import { useQuery } from '@tanstack/react-query';
import { assetList } from '@/lib/academics';
import { selectCls } from './shared';

export interface StudentFilter {
  programId: string;
  batchId: string;
  semesterId: string;
}
export const NO_FILTER: StudentFilter = { programId: '', batchId: '', semesterId: '' };

/** Program, batch and semester pickers so finance can narrow any list to one group of students. */
export function StudentFilters({ value, onChange }: { value: StudentFilter; onChange: (v: StudentFilter) => void }) {
  const programs = useQuery({ queryKey: ['finance-programs'], queryFn: () => assetList('programs') });
  const batches = useQuery({ queryKey: ['finance-batches'], queryFn: () => assetList('batches') });
  const semesters = useQuery({ queryKey: ['finance-semesters'], queryFn: () => assetList('semesters') });
  const set = (k: keyof StudentFilter) => (e: React.ChangeEvent<HTMLSelectElement>) => onChange({ ...value, [k]: e.target.value });
  return (
    <>
      <select value={value.programId} onChange={set('programId')} className={selectCls}>
        <option value="">All programs</option>
        {(programs.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
      </select>
      <select value={value.batchId} onChange={set('batchId')} className={selectCls}>
        <option value="">All batches</option>
        {(batches.data ?? []).map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
      </select>
      <select value={value.semesterId} onChange={set('semesterId')} className={selectCls}>
        <option value="">All semesters</option>
        {(semesters.data ?? []).map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
      </select>
    </>
  );
}

/** Only non-empty filters, ready to spread into an API call. */
export function filterParams(f: StudentFilter) {
  return {
    programId: f.programId || undefined,
    batchId: f.batchId || undefined,
    semesterId: f.semesterId || undefined,
  };
}
