import { dueByNow, overdueOf, splitInstallments } from './installments';

describe('installments', () => {
  it('splits into equal parts and puts rounding on the last one', () => {
    const parts = splitInstallments(100, 3, new Date('2026-01-31T00:00:00Z'), 1);
    expect(parts.map((p) => p.amount)).toEqual([33.33, 33.33, 33.34]);
    expect(parts.reduce((s, p) => s + p.amount, 0)).toBeCloseTo(100, 2);
  });

  it('only counts installments already due', () => {
    const parts = splitInstallments(300, 3, new Date('2026-01-01T00:00:00Z'), 1);
    expect(dueByNow(300, null, parts, new Date('2026-02-15T00:00:00Z'))).toBe(200);
  });

  it('treats an invoice without installments as due on its due date', () => {
    expect(dueByNow(500, new Date('2026-01-01'), [], new Date('2026-02-01'))).toBe(500);
    expect(dueByNow(500, new Date('2026-03-01'), [], new Date('2026-02-01'))).toBe(0);
  });

  it('overdue is what has fallen due less what was paid, oldest unpaid date first', () => {
    const installments = splitInstallments(300, 3, new Date('2026-01-01T00:00:00Z'), 1);
    const now = new Date('2026-02-15T00:00:00Z');
    expect(overdueOf({ amount: 300, paidAmount: 0, dueDate: installments[2].dueDate, installments }, now)).toEqual({
      overdue: 200,
      oldestDue: installments[0].dueDate,
    });
    const paidFirst = overdueOf({ amount: 300, paidAmount: 100, dueDate: installments[2].dueDate, installments }, now);
    expect(paidFirst.overdue).toBe(100);
    expect(paidFirst.oldestDue).toEqual(installments[1].dueDate);
    expect(overdueOf({ amount: 300, paidAmount: 200, dueDate: installments[2].dueDate, installments }, now).overdue).toBe(0);
  });
});
