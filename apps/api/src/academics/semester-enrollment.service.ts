import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { SemesterRegistrationService } from './semester-registration.service';
import { FinanceService } from '../finance/finance.service';

@Injectable()
export class SemesterEnrollmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly registrations: SemesterRegistrationService,
    private readonly finance: FinanceService,
  ) {}

  private async ensureRefs(studentProfileId: string, semesterId: string) {
    const [student, semester] = await Promise.all([
      this.prisma.studentProfile.findUnique({ where: { id: studentProfileId } }),
      this.prisma.semester.findUnique({ where: { id: semesterId } }),
    ]);
    if (!student) throw new NotFoundException('Student not found');
    if (!semester) throw new NotFoundException('Semester not found');
  }

  /** Registers one student under the registration policy; a repeat call is harmless. */
  async enroll(studentProfileId: string, semesterId: string, actorId?: string) {
    await this.ensureRefs(studentProfileId, semesterId);
    const key = { studentProfileId_semesterId: { studentProfileId, semesterId } };
    const existing = await this.prisma.semesterEnrollment.findUnique({ where: key });
    if (existing && existing.status !== 'WITHDRAWN') return existing;
    const { failed } = await this.registrations.register(semesterId, [studentProfileId], {}, actorId);
    if (failed.length) throw new BadRequestException(`${failed[0].studentId}: ${failed[0].reason}`);
    return this.prisma.semesterEnrollment.findUniqueOrThrow({ where: key });
  }

  async withdraw(studentProfileId: string, semesterId: string, actorId?: string) {
    await this.ensureRefs(studentProfileId, semesterId);
    const existing = await this.prisma.semesterEnrollment.findUnique({
      where: { studentProfileId_semesterId: { studentProfileId, semesterId } },
    });
    if (!existing) throw new NotFoundException('Semester enrollment not found');
    const record = await this.prisma.semesterEnrollment.update({
      where: { id: existing.id },
      data: { status: 'WITHDRAWN', withdrawnAt: new Date() },
    });
    await this.audit.record({
      userId: actorId,
      action: 'academic.semesterEnrollment.withdraw',
      entityType: 'SemesterEnrollment',
      entityId: record.id,
      meta: { studentProfileId, semesterId },
    });
    await this.finance.onWithdrawal(studentProfileId, semesterId, actorId).catch(() => undefined);
    return record;
  }

  async complete(studentProfileId: string, semesterId: string, termGpa?: number, actorId?: string) {
    await this.ensureRefs(studentProfileId, semesterId);
    const record = await this.prisma.semesterEnrollment.upsert({
      where: { studentProfileId_semesterId: { studentProfileId, semesterId } },
      update: { status: 'COMPLETED', termGpa },
      create: { studentProfileId, semesterId, status: 'COMPLETED', termGpa },
    });
    await this.audit.record({
      userId: actorId,
      action: 'academic.semesterEnrollment.complete',
      entityType: 'SemesterEnrollment',
      entityId: record.id,
      meta: { studentProfileId, semesterId, termGpa },
    });
    return record;
  }

  async findByStudent(studentProfileId: string, page = 1, limit = 20) {
    const p = Math.max(page, 1);
    const l = Math.min(Math.max(limit, 1), 100);
    const where: Prisma.SemesterEnrollmentWhereInput = { studentProfileId };
    const [total, data] = await this.prisma.$transaction([
      this.prisma.semesterEnrollment.count({ where }),
      this.prisma.semesterEnrollment.findMany({
        where,
        include: { semester: { include: { academicYear: true } } },
        orderBy: { enrolledAt: 'desc' },
        skip: (p - 1) * l,
        take: l,
      }),
    ]);
    return { data, meta: { page: p, limit: l, total, totalPages: Math.ceil(total / l) } };
  }

  async findBySemester(semesterId: string, page = 1, limit = 20) {
    const p = Math.max(page, 1);
    const l = Math.min(Math.max(limit, 1), 100);
    const where: Prisma.SemesterEnrollmentWhereInput = { semesterId };
    const [total, data] = await this.prisma.$transaction([
      this.prisma.semesterEnrollment.count({ where }),
      this.prisma.semesterEnrollment.findMany({
        where,
        include: { studentProfile: { include: { user: true } } },
        orderBy: { enrolledAt: 'desc' },
        skip: (p - 1) * l,
        take: l,
      }),
    ]);
    return { data, meta: { page: p, limit: l, total, totalPages: Math.ceil(total / l) } };
  }
}
