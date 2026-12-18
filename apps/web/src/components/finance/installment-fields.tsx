'use client';

import { Label } from '@/components/ui/label';
import { selectCls } from './shared';

export interface InstallmentChoice {
  installments: number;
  intervalMonths: number;
}
export const SINGLE_PAYMENT: InstallmentChoice = { installments: 1, intervalMonths: 1 };

/** "Pay in 3 installments, one a month". The first one falls on the due date. */
export function InstallmentFields({ value, onChange }: { value: InstallmentChoice; onChange: (v: InstallmentChoice) => void }) {
  return (
    <>
      <div className="space-y-1.5">
        <Label>Payment</Label>
        <select value={value.installments} onChange={(e) => onChange({ ...value, installments: Number(e.target.value) })} className={selectCls}>
          <option value={1}>One payment</option>
          {[2, 3, 4, 5, 6, 9, 12].map((n) => <option key={n} value={n}>{n} installments</option>)}
        </select>
      </div>
      {value.installments > 1 ? (
        <div className="space-y-1.5">
          <Label>One every</Label>
          <select value={value.intervalMonths} onChange={(e) => onChange({ ...value, intervalMonths: Number(e.target.value) })} className={selectCls}>
            {[1, 2, 3, 6].map((n) => <option key={n} value={n}>{n === 1 ? 'month' : `${n} months`}</option>)}
          </select>
        </div>
      ) : null}
    </>
  );
}
