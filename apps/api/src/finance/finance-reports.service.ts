import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { overdueOf } from './installments';

export type CollectionGroup = 'day' | 'cashier' | 'method' | 'program' | 'batch' | 'semester';

interface WhoFilter {
  programId?: string;
  batchId?: string;
  semesterId?: string;
}

const round = (n: number) => Math.round(n * 100) / 100;

/** Read-only finance reports: who owes, what was collected, who is on aid, and a student's statement. */
@Injectable()
export class FinanceReportsService {
  constructor(private readonly prisma: PrismaService) {}

  private who(f: WhoFilter): Prisma.StudentProfileWhereInput | undefined {
    if (!f.programId && !f.batchId) return undefined;
    return { ...(f.programId ? { programId: f.programId } : {}), ...(f.batchId ? { batchId: f.batchId } : {}) };
  }

  /** Students who still owe money, largest balance first. */
  async outstanding(f: WhoFilter & { overdueOnly?: boolean; search?: string }) {
    const where: Prisma.InvoiceWhereInput = { status: { not: 'CANCELLED' } };
    if (f.semesterId) where.semesterId = f.semesterId;
    const who = this.who(f);
    const studentWhere: Prisma.StudentProfileWhereInput = { ...(who ?? {}) };
    if (f.search) {
      studentWhere.OR = [
        { studentId: { contains: f.search, mode: 'insensitive' } },
        { user: { firstName: { contains: f.search, mode: 'insensitive' } } },
        { user: { lastName: { contains: f.search, mode: 'insensitive' } } },
      ];
    }
    if (Object.keys(studentWhere).length) where.studentProfile = studentWhere;

    const invoices = await this.prisma.invoice.findMany({
      where,
      select: {
        studentProfileId: true,
        amount: true,
        paidAmount: true,
        dueDate: true,
        installments: { select: { amount: true, dueDate: true } },
        studentProfile: {
          select: {
            studentId: true,
            user: { select: { firstName: true, lastName: true } },
            academicProgram: { select: { code: true } },
            batch: { select: { name: true } },
          },
        },
      },
    });

    const now = new Date();
    const byStudent = new Map<string, { id: string; studentId: string; name: string; program: string | null; batch: string | null; billed: number; paid: number; balance: number; overdue: number; oldestDue: Date | null; openInvoices: number }>();
    for (const i of invoices) {
      const owed = i.amount - i.paidAmount;
      let row = byStudent.get(i.studentProfileId);
      if (!row) {
        const s = i.studentProfile;
        row = {
          id: i.studentProfileId,
          studentId: s.studentId,
          name: `${s.user.firstName} ${s.user.lastName}`,
          program: s.academicProgram?.code ?? null,
          batch: s.batch?.name ?? null,
          billed: 0,
          paid: 0,
          balance: 0,
          overdue: 0,
          oldestDue: null,
          openInvoices: 0,
        };
        byStudent.set(i.studentProfileId, row);
      }
      row.billed += i.amount;
      row.paid += i.paidAmount;
      if (owed > 0.004) {
        row.balance += owed;
        row.openInvoices += 1;
        const late = overdueOf(i, now);
        if (late.overdue > 0) {
          row.overdue += late.overdue;
          if (late.oldestDue && (!row.oldestDue || late.oldestDue < row.oldestDue)) row.oldestDue = late.oldestDue;
        }
      }
    }

    let rows = [...byStudent.values()].filter((r) => r.balance > 0.004);
    if (f.overdueOnly) rows = rows.filter((r) => r.overdue > 0.004);
    rows.sort((a, b) => b.balance - a.balance);
    const data = rows.map((r) => ({ ...r, billed: round(r.billed), paid: round(r.paid), balance: round(r.balance), overdue: round(r.overdue) }));
    return {
      data,
      totals: {
        students: data.length,
        balance: round(data.reduce((s, r) => s + r.balance, 0)),
        overdue: round(data.reduce((s, r) => s + r.overdue, 0)),
      },
    };
  }

  /** Money received, grouped by day, cashier, method, program, batch or semester. Reversals count against the total. */
  async collections(f: WhoFilter & { groupBy?: CollectionGroup; from?: string; to?: string }) {
    const groupBy: CollectionGroup = f.groupBy ?? 'day';
    const where: Prisma.PaymentWhereInput = {};
    if (f.from || f.to) {
      where.paidAt = {};
      if (f.from) where.paidAt.gte = new Date(`${f.from}T00:00:00`);
      if (f.to) where.paidAt.lte = new Date(`${f.to}T23:59:59.999`);
    }
    const inv: Prisma.InvoiceWhereInput = {};
    if (f.semesterId) inv.semesterId = f.semesterId;
    const who = this.who(f);
    if (who) inv.studentProfile = who;
    if (Object.keys(inv).length) where.invoice = inv;

    const payments = await this.prisma.payment.findMany({
      where,
      select: {
        amount: true,
        method: true,
        paidAt: true,
        recorder: { select: { firstName: true, lastName: true } },
        invoice: {
          select: {
            semester: { select: { name: true } },
            studentProfile: { select: { academicProgram: { select: { code: true } }, batch: { select: { name: true } } } },
          },
        },
      },
      take: 50000,
    });

    const groups = new Map<string, { label: string; count: number; received: number; reversed: number }>();
    for (const p of payments) {
      let label: string;
      switch (groupBy) {
        case 'cashier': label = p.recorder ? `${p.recorder.firstName} ${p.recorder.lastName}` : 'Not recorded'; break;
        case 'method': label = p.method.replace(/_/g, ' '); break;
        case 'program': label = p.invoice.studentProfile.academicProgram?.code ?? 'No program'; break;
        case 'batch': label = p.invoice.studentProfile.batch?.name ?? 'No batch'; break;
        case 'semester': label = p.invoice.semester?.name ?? 'No semester'; break;
        default: label = p.paidAt.toISOString().slice(0, 10);
      }
      const g = groups.get(label) ?? { label, count: 0, received: 0, reversed: 0 };
      g.count += 1;
      if (p.amount >= 0) g.received += p.amount;
      else g.reversed += -p.amount;
      groups.set(label, g);
    }
    const data = [...groups.values()]
      .map((g) => ({ ...g, received: round(g.received), reversed: round(g.reversed), net: round(g.received - g.reversed) }))
      .sort((a, b) => (groupBy === 'day' ? b.label.localeCompare(a.label) : b.net - a.net));
    return {
      groupBy,
      data,
      totals: {
        payments: data.reduce((s, r) => s + r.count, 0),
        received: round(data.reduce((s, r) => s + r.received, 0)),
        reversed: round(data.reduce((s, r) => s + r.reversed, 0)),
        net: round(data.reduce((s, r) => s + r.net, 0)),
      },
    };
  }

  /** Students on a scholarship, a discount, a sponsor or an exemption. */
  async aid(f: WhoFilter) {
    const who = this.who(f);
    const student = { select: { id: true, studentId: true, user: { select: { firstName: true, lastName: true } }, academicProgram: { select: { code: true } }, batch: { select: { name: true } } } } as const;
    const flat = (s: { id: string; studentId: string; user: { firstName: string; lastName: string }; academicProgram: { code: string } | null; batch: { name: string } | null }) => ({
      studentProfileId: s.id,
      studentId: s.studentId,
      name: `${s.user.firstName} ${s.user.lastName}`,
      program: s.academicProgram?.code ?? null,
      batch: s.batch?.name ?? null,
    });
    const now = new Date();

    const [awards, exceptions, discounted] = await Promise.all([
      this.prisma.studentAward.findMany({
        where: { status: 'ACTIVE', ...(who ? { studentProfile: who } : {}) },
        include: { studentProfile: student, scholarship: { select: { name: true, code: true } } },
        orderBy: { awardedAt: 'desc' },
      }),
      this.prisma.clearanceException.findMany({
        where: { revokedAt: null, OR: [{ validUntil: null }, { validUntil: { gt: now } }], ...(who ? { studentProfile: who } : {}) },
        include: { studentProfile: student },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.invoice.groupBy({
        by: ['studentProfileId'],
        where: { status: { not: 'CANCELLED' }, discountAmount: { gt: 0 }, ...(f.semesterId ? { semesterId: f.semesterId } : {}), ...(who ? { studentProfile: who } : {}) },
        _sum: { discountAmount: true },
      }),
    ]);

    const discountStudents = discounted.length
      ? await this.prisma.studentProfile.findMany({ where: { id: { in: discounted.map((d) => d.studentProfileId) } }, ...student })
      : [];
    const byId = new Map(discountStudents.map((s) => [s.id, s]));

    return {
      scholarships: awards.map((a) => ({
        ...flat(a.studentProfile),
        scholarship: a.scholarship.name,
        amount: a.amount,
        expiresAt: a.expiresAt,
      })),
      sponsored: exceptions.map((e) => ({
        ...flat(e.studentProfile),
        kind: e.kind,
        sponsor: e.sponsorName,
        reason: e.reason,
        validUntil: e.validUntil,
      })),
      discounts: discounted
        .filter((d) => byId.has(d.studentProfileId))
        .map((d) => ({ ...flat(byId.get(d.studentProfileId)!), amount: round(d._sum.discountAmount ?? 0) }))
        .sort((a, b) => b.amount - a.amount),
    };
  }

  /** Everything one student was charged and paid, in date order with a running balance. */
  async statement(studentProfileId: string) {
    const student = await this.prisma.studentProfile.findUnique({
      where: { id: studentProfileId },
      select: {
        id: true,
        studentId: true,
        user: { select: { firstName: true, lastName: true } },
        academicProgram: { select: { code: true, name: true } },
        batch: { select: { name: true } },
      },
    });
    if (!student) throw new NotFoundException('Student not found');

    const [invoices, credits] = await Promise.all([
      this.prisma.invoice.findMany({
        where: { studentProfileId, status: { not: 'CANCELLED' } },
        include: { payments: { include: { recorder: { select: { firstName: true, lastName: true } } } }, semester: { select: { name: true } } },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.studentCredit.aggregate({ where: { studentProfileId }, _sum: { amount: true } }),
    ]);

    type Entry = { date: Date; type: 'INVOICE' | 'PAYMENT' | 'REVERSAL'; reference: string; description: string; charge: number; payment: number; balance: number };
    const entries: Omit<Entry, 'balance'>[] = [];
    for (const i of invoices) {
      entries.push({ date: i.createdAt, type: 'INVOICE', reference: i.number, description: `${i.item}${i.semester ? ` (${i.semester.name})` : ''}`, charge: i.amount, payment: 0 });
      for (const p of i.payments) {
        entries.push({
          date: p.paidAt,
          type: p.amount < 0 ? 'REVERSAL' : 'PAYMENT',
          reference: p.receiptNumber,
          description: `${p.amount < 0 ? 'Reversal' : p.method.replace(/_/g, ' ')} for ${i.number}${p.recorder ? ` · ${p.recorder.firstName} ${p.recorder.lastName}` : ''}`,
          charge: 0,
          payment: p.amount,
        });
      }
    }
    entries.sort((a, b) => a.date.getTime() - b.date.getTime());
    let running = 0;
    const ledger: Entry[] = entries.map((e) => {
      running += e.charge - e.payment;
      return { ...e, balance: round(running) };
    });
    const billed = invoices.reduce((s, i) => s + i.amount, 0);
    const paid = invoices.reduce((s, i) => s + i.paidAmount, 0);
    return {
      student: {
        id: student.id,
        studentId: student.studentId,
        name: `${student.user.firstName} ${student.user.lastName}`,
        program: student.academicProgram ? `${student.academicProgram.code} ${student.academicProgram.name}` : null,
        batch: student.batch?.name ?? null,
      },
      ledger,
      totals: { billed: round(billed), paid: round(paid), balance: round(billed - paid), credit: round(credits._sum.amount ?? 0) },
    };
  }
}
