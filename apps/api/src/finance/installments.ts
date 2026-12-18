export interface InstallmentLike {
  amount: number;
  dueDate: Date;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Splits an amount into equal parts, one per month. The last part takes any rounding. */
export function splitInstallments(amount: number, count: number, firstDue: Date, everyMonths = 1): InstallmentLike[] {
  const parts: InstallmentLike[] = [];
  const each = round2(amount / count);
  let left = round2(amount);
  for (let i = 0; i < count; i++) {
    const due = new Date(firstDue);
    due.setMonth(due.getMonth() + i * everyMonths);
    const part = i === count - 1 ? left : each;
    parts.push({ amount: part, dueDate: due });
    left = round2(left - part);
  }
  return parts;
}

/**
 * How much of an invoice has fallen due by `now`. Without installments the whole invoice falls due
 * on its due date. With them, each part falls due on its own date.
 */
export function dueByNow(amount: number, dueDate: Date | null, installments: InstallmentLike[] | undefined, now = new Date()): number {
  if (installments && installments.length) {
    return installments.filter((i) => i.dueDate < now).reduce((s, i) => s + i.amount, 0);
  }
  return dueDate && dueDate < now ? amount : 0;
}

/** What is overdue now (due and not yet paid), and the oldest date that is still unpaid. */
export function overdueOf(
  inv: { amount: number; paidAmount: number; dueDate: Date | null; installments?: InstallmentLike[] },
  now = new Date(),
): { overdue: number; oldestDue: Date | null } {
  const overdue = Math.max(dueByNow(inv.amount, inv.dueDate, inv.installments, now) - inv.paidAmount, 0);
  if (overdue <= 0.004) return { overdue: 0, oldestDue: null };
  if (inv.installments?.length) {
    // Payments fill the oldest installment first, so the oldest unpaid one is the first not fully covered.
    let covered = inv.paidAmount;
    for (const i of [...inv.installments].sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime())) {
      if (covered + 0.004 < i.amount) return { overdue: round2(overdue), oldestDue: i.dueDate };
      covered -= i.amount;
    }
  }
  return { overdue: round2(overdue), oldestDue: inv.dueDate };
}
