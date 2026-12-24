'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Settings2 } from 'lucide-react';
import { toast } from 'sonner';
import { financeSettings, updateFinanceSettings, type FinanceSettings } from '@/lib/finance-api';
import { Input } from '@/components/ui/input';
import { CardShell, selectCls } from './shared';

/** What billing does by itself when a student registers, withdraws or changes program. */
export function BillingSettings() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['finance-settings'], queryFn: financeSettings });
  const save = useMutation({
    mutationFn: (data: Partial<FinanceSettings>) => updateFinanceSettings(data),
    onSuccess: () => { toast.success('Saved'); qc.invalidateQueries({ queryKey: ['finance-settings'] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const s = q.data;
  const toggle = (key: 'autoBillOnRegistration' | 'cancelOnWithdrawal' | 'rebillOnProgramChange', label: string, help: string) => (
    <label className="flex items-start gap-3 text-sm">
      <input type="checkbox" className="mt-1" disabled={!s || save.isPending} checked={Boolean(s?.[key])} onChange={(e) => save.mutate({ [key]: e.target.checked })} />
      <span><span className="font-medium">{label}</span><span className="block text-muted-foreground">{help}</span></span>
    </label>
  );
  return (
    <CardShell title="Automatic billing" description="What happens by itself, so finance does not have to remember." icon={<Settings2 className="h-5 w-5" />}>
      <div className="grid gap-5 lg:grid-cols-3">
        {toggle('autoBillOnRegistration', 'Bill when a student registers', 'As soon as a student is registered for a semester, they are billed from the fee structures. Fees a student already has for the semester are not billed twice.')}
        {toggle('cancelOnWithdrawal', 'Cancel unpaid fees on withdrawal', 'When a student withdraws from a semester, their unpaid invoices for it are cancelled. Paid ones wait for you under "Withdrawals to review".')}
        {toggle('rebillOnProgramChange', 'Re-issue fees on program change', 'When a student changes program, unpaid fees for their registered semesters are cancelled and issued again from the new program. If money was already paid, it is left for you to review.')}
      </div>
      {s?.autoBillOnRegistration ? (
        <div className="mt-5 flex flex-wrap items-end gap-4 text-sm">
          <label className="space-y-1">
            <span className="block text-muted-foreground">Due after registration</span>
            <span className="flex items-center gap-2">
              <Input type="number" min="0" max="365" className="w-24" defaultValue={s.dueDaysAfterRegistration} key={s.dueDaysAfterRegistration}
                onBlur={(e) => Number(e.target.value) !== s.dueDaysAfterRegistration && save.mutate({ dueDaysAfterRegistration: Number(e.target.value) })} /> days
            </span>
          </label>
          <label className="space-y-1">
            <span className="block text-muted-foreground">Pay in</span>
            <select className={selectCls} value={s.defaultInstallments} onChange={(e) => save.mutate({ defaultInstallments: Number(e.target.value) })}>
              <option value={1}>One payment</option>
              {[2, 3, 4, 6, 12].map((n) => <option key={n} value={n}>{n} installments (monthly)</option>)}
            </select>
          </label>
        </div>
      ) : null}
    </CardShell>
  );
}
