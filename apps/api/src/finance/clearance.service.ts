import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ClearanceExceptionKind, ClearancePolicy, ClearancePurpose, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { overdueOf } from './installments';

export type ClearanceStatus =
  | 'CLEARED'
  | 'PARTIALLY_CLEARED'
  | 'NOT_CLEARED'
  | 'EXEMPTED'
  | 'SPONSORED'
  | 'UNDER_REVIEW';

export interface ClearanceResult {
  status: ClearanceStatus;
  /** The balance this purpose looks at (overdue only, or everything owed). */
  balance: number;
  billed: number;
  paid: number;
  /** True when the purpose requires clearance and the student does not have it. */
  blocked: boolean;
  /** Share of the billed amount already paid, 0-100 (100 when nothing is billed). */
  paidPercent: number;
  /** True when interim marks (mid-term, assignments) are held back: the rule asks for a share of the fees first. */
  interimBlocked: boolean;
  /** Why a student is exempted, sponsored or under review. */
  note?: string;
}

const OPEN = ['PENDING', 'PARTIALLY_PAID', 'OVERDUE'] as const;
const round2 = (n: number) => Number(n.toFixed(2));

/**
 * Works out whether students have met their financial obligations. Finance owns the
 * transactions; other modules only ask for a status and never touch the money.
 */
@Injectable()
export class ClearanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // ------------------------------------------------------------------ Policies

  async policies(): Promise<ClearancePolicy[]> {
    const rows = await this.prisma.clearancePolicy.findMany();
    const order: ClearancePurpose[] = ['REGISTRATION', 'EXAMINATION', 'RESULTS', 'ATTENDANCE', 'GRADUATION'];
    return order.map((p) => rows.find((r) => r.purpose === p) ?? { purpose: p, required: false, allowedBalance: 0, overdueOnly: false, minPaidPercent: 0, updatedAt: new Date() });
  }

  async policy(purpose: ClearancePurpose): Promise<ClearancePolicy> {
    return (await this.policies()).find((p) => p.purpose === purpose)!;
  }

  async updatePolicy(
    purpose: ClearancePurpose,
    data: { required?: boolean; allowedBalance?: number; overdueOnly?: boolean; minPaidPercent?: number },
    actorId?: string,
  ) {
    const row = await this.prisma.clearancePolicy.upsert({
      where: { purpose },
      update: data,
      create: { purpose, ...data },
    });
    await this.audit.record({ userId: actorId, action: 'finance.clearance.policy', entityType: 'ClearancePolicy', entityId: purpose, meta: data });
    return row;
  }

  // ---------------------------------------------------------------- Evaluation

  /** Status of each student for one purpose. */
  async evaluate(studentProfileIds: string[], purpose: ClearancePurpose): Promise<Map<string, ClearanceResult>> {
    const out = new Map<string, ClearanceResult>();
    if (studentProfileIds.length === 0) return out;
    const policy = await this.policy(purpose);
    const now = new Date();
    const base = { studentProfileId: { in: studentProfileIds }, status: { not: 'CANCELLED' as const } };

    const [all, overdue, exceptions] = await Promise.all([
      this.prisma.invoice.groupBy({ by: ['studentProfileId'], where: { ...base, status: { in: [...OPEN, 'PAID'] } }, _sum: { amount: true, paidAmount: true } }),
      this.prisma.invoice.findMany({
        where: { ...base, status: { in: [...OPEN] } },
        select: { studentProfileId: true, amount: true, paidAmount: true, dueDate: true, installments: { select: { amount: true, dueDate: true } } },
      }),
      this.prisma.clearanceException.findMany({
        where: {
          studentProfileId: { in: studentProfileIds },
          revokedAt: null,
          validFrom: { lte: now },
          OR: [{ validUntil: null }, { validUntil: { gt: now } }],
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    const totals = new Map(all.map((r) => [r.studentProfileId, r._sum]));
    // Overdue counts only what has fallen due: a whole invoice on its due date, or each installment on its own date.
    const late = new Map<string, number>();
    for (const inv of overdue) late.set(inv.studentProfileId, (late.get(inv.studentProfileId) ?? 0) + overdueOf(inv, now).overdue);
    const held = new Map<string, typeof exceptions>();
    for (const e of exceptions) {
      if (e.purposes.length && !e.purposes.includes(purpose)) continue;
      held.set(e.studentProfileId, [...(held.get(e.studentProfileId) ?? []), e]);
    }

    for (const id of studentProfileIds) {
      const t = totals.get(id);
      const billed = t?.amount ?? 0;
      const paid = t?.paidAmount ?? 0;
      const balance = round2(policy.overdueOnly ? (late.get(id) ?? 0) : Math.max(billed - paid, 0));

      let status: ClearanceStatus;
      let note: string | undefined;
      const paidPercent = billed > 0 ? Math.min((paid / billed) * 100, 100) : 100;
      const mine = held.get(id) ?? [];
      const review = mine.find((e) => e.kind === 'UNDER_REVIEW');
      const waiver = mine.find((e) => e.kind === 'EXEMPTED' || e.kind === 'SPONSORED');
      if (review) {
        status = 'UNDER_REVIEW';
        note = review.reason;
      } else if (waiver) {
        status = waiver.kind as ClearanceStatus;
        note = waiver.kind === 'SPONSORED' && waiver.sponsorName ? `${waiver.sponsorName}: ${waiver.reason}` : waiver.reason;
      } else if (
        purpose === 'ATTENDANCE'
          ? paidPercent >= (policy.minPaidPercent > 0 ? policy.minPaidPercent : 0.01) || billed <= 0
          : balance <= policy.allowedBalance + 0.001
      ) {
        status = 'CLEARED';
      } else {
        status = paid > 0 ? 'PARTIALLY_CLEARED' : 'NOT_CLEARED';
      }
      const ok = status === 'CLEARED' || status === 'EXEMPTED' || status === 'SPONSORED';
      const interimBlocked =
        purpose === 'RESULTS' && policy.required && policy.minPaidPercent > 0 && !waiver && paidPercent < policy.minPaidPercent - 0.001;
      out.set(id, { status, balance, billed: round2(billed), paid: round2(paid), blocked: policy.required && !ok, paidPercent: round2(paidPercent), interimBlocked, note });
    }
    return out;
  }

  async evaluateOne(studentProfileId: string, purpose: ClearancePurpose): Promise<ClearanceResult> {
    return (await this.evaluate([studentProfileId], purpose)).get(studentProfileId)!;
  }

  /** Refuses when the purpose requires clearance and the student has none. */
  async ensure(studentProfileId: string, purpose: ClearancePurpose, overrideReason?: string) {
    const result = await this.evaluateOne(studentProfileId, purpose);
    if (!result.blocked) return result;
    if (overrideReason?.trim()) return result;
    throw new ForbiddenException(
      `Financial clearance for ${purpose.toLowerCase()} is not met (${result.status.replace(/_/g, ' ').toLowerCase()}, balance ${result.balance.toFixed(2)}).`,
    );
  }

  /** The statuses a student has for every purpose, for one student's screen. */
  async overview(studentProfileId: string) {
    const student = await this.prisma.studentProfile.findUnique({ where: { id: studentProfileId }, select: { id: true } });
    if (!student) throw new NotFoundException('Student not found');
    const purposes: ClearancePurpose[] = ['REGISTRATION', 'EXAMINATION', 'RESULTS', 'ATTENDANCE', 'GRADUATION'];
    const results = await Promise.all(purposes.map((p) => this.evaluateOne(studentProfileId, p)));
    return purposes.map((purpose, i) => ({ purpose, ...results[i] }));
  }

  /** Students with their status for a purpose. Filters on status are applied after it is worked out. */
  async list(params: { purpose: ClearancePurpose; search?: string; programId?: string; batchId?: string; semesterId?: string; status?: string; page?: number; limit?: number }) {
    const where: Prisma.StudentProfileWhereInput = { status: 'ACTIVE' };
    if (params.semesterId) where.semesterEnrollments = { some: { semesterId: params.semesterId, status: { not: 'WITHDRAWN' } } };
    if (params.programId) where.programId = params.programId;
    if (params.batchId) where.batchId = params.batchId;
    if (params.search) {
      where.OR = [
        { studentId: { contains: params.search, mode: 'insensitive' } },
        { user: { firstName: { contains: params.search, mode: 'insensitive' } } },
        { user: { lastName: { contains: params.search, mode: 'insensitive' } } },
      ];
    }
    const students = await this.prisma.studentProfile.findMany({
      where,
      take: 5000,
      orderBy: { studentId: 'asc' },
      select: {
        id: true,
        studentId: true,
        user: { select: { firstName: true, lastName: true } },
        academicProgram: { select: { code: true } },
        batch: { select: { name: true } },
      },
    });
    const results = await this.evaluate(students.map((s) => s.id), params.purpose);
    let rows = students.map((s) => ({
      id: s.id,
      studentId: s.studentId,
      name: `${s.user.firstName} ${s.user.lastName}`,
      program: s.academicProgram?.code ?? null,
      batch: s.batch?.name ?? null,
      ...results.get(s.id)!,
    }));

    const counts: Record<string, number> = {};
    for (const r of rows) counts[r.status] = (counts[r.status] ?? 0) + 1;
    if (params.status) rows = rows.filter((r) => r.status === params.status);

    const page = Math.max(params.page ?? 1, 1);
    const limit = Math.min(Math.max(params.limit ?? 25, 1), 100);
    return {
      data: rows.slice((page - 1) * limit, page * limit),
      meta: { page, limit, total: rows.length, totalPages: Math.ceil(rows.length / limit), counts },
    };
  }

  // ---------------------------------------------------------------- Exceptions

  async listExceptions(params: { studentProfileId?: string; active?: boolean } = {}) {
    const now = new Date();
    return this.prisma.clearanceException.findMany({
      where: {
        studentProfileId: params.studentProfileId,
        ...(params.active ? { revokedAt: null, OR: [{ validUntil: null }, { validUntil: { gt: now } }] } : {}),
      },
      include: { studentProfile: { select: { studentId: true, user: { select: { firstName: true, lastName: true } } } } },
      orderBy: { createdAt: 'desc' },
      take: 300,
    });
  }

  async createException(
    dto: { studentProfileId: string; kind: ClearanceExceptionKind; sponsorName?: string; reason: string; purposes?: ClearancePurpose[]; validUntil?: string },
    actorId?: string,
  ) {
    const student = await this.prisma.studentProfile.findUnique({ where: { id: dto.studentProfileId }, select: { id: true } });
    if (!student) throw new BadRequestException('Student not found');
    if (dto.kind === 'SPONSORED' && !dto.sponsorName?.trim()) throw new BadRequestException('Name the sponsor');
    const row = await this.prisma.clearanceException.create({
      data: {
        studentProfileId: dto.studentProfileId,
        kind: dto.kind,
        sponsorName: dto.sponsorName?.trim() || null,
        reason: dto.reason,
        purposes: dto.purposes ?? [],
        validUntil: dto.validUntil ? new Date(dto.validUntil) : null,
        createdBy: actorId,
      },
    });
    await this.audit.record({ userId: actorId, action: 'finance.clearance.exception.create', entityType: 'ClearanceException', entityId: row.id, meta: { kind: dto.kind, student: dto.studentProfileId } });
    return row;
  }

  async revokeException(id: string, actorId?: string) {
    const row = await this.prisma.clearanceException.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Exception not found');
    if (row.revokedAt) throw new BadRequestException('Already revoked');
    const updated = await this.prisma.clearanceException.update({ where: { id }, data: { revokedAt: new Date(), revokedBy: actorId } });
    await this.audit.record({ userId: actorId, action: 'finance.clearance.exception.revoke', entityType: 'ClearanceException', entityId: id });
    return updated;
  }
}
