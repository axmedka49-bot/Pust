import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { BatchStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { MovementsService } from './movements.service';

const PAGE_SIZE = 20;
const name = { select: { firstName: true, lastName: true } } as const;

/** Batch detail, membership, import and lifecycle. */
@Injectable()
export class BatchesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly movements: MovementsService,
  ) {}

  async detail(id: string) {
    const batch = await this.prisma.batch.findUnique({
      where: { id },
      include: {
        program: { include: { department: { include: { faculty: true } } } },
        admissionYear: true,
        startingSemester: true,
        curriculum: { select: { id: true, name: true } },
        sections: { orderBy: { name: 'asc' }, include: { _count: { select: { students: true } } } },
      },
    });
    if (!batch) throw new NotFoundException('Batch not found');

    const members = { batchId: id };
    const [students, unsectioned, gpa, registrations, grades] = await Promise.all([
      this.prisma.studentProfile.count({ where: members }),
      this.prisma.studentProfile.count({ where: { ...members, sectionId: null } }),
      this.prisma.studentProfile.aggregate({
        where: { ...members, currentGpa: { not: null } },
        _avg: { currentGpa: true },
        _min: { currentGpa: true },
        _max: { currentGpa: true },
        _count: { currentGpa: true },
      }),
      this.prisma.semesterEnrollment.groupBy({
        by: ['semesterId'],
        where: { status: 'ENROLLED', studentProfile: members },
        _count: true,
      }),
      this.prisma.assessmentGrade.groupBy({
        by: ['grade'],
        where: { status: 'PUBLISHED', studentProfile: members },
        _count: true,
      }),
    ]);
    const semesters = await this.prisma.semester.findMany({
      where: { id: { in: registrations.map((r) => r.semesterId) } },
      orderBy: { startDate: 'asc' },
    });

    return {
      ...batch,
      students,
      unsectioned,
      distribution: semesters.map((s) => ({
        semester: s.name,
        students: registrations.find((r) => r.semesterId === s.id)?._count ?? 0,
      })),
      performance: {
        withGpa: gpa._count.currentGpa,
        average: gpa._avg.currentGpa,
        lowest: gpa._min.currentGpa,
        highest: gpa._max.currentGpa,
        grades: grades
          .map((g) => ({ grade: g.grade ?? 'Ungraded', count: g._count }))
          .sort((a, b) => a.grade.localeCompare(b.grade)),
      },
    };
  }

  /** Members of the batch, optionally of one section ("none" = without a section). */
  students(id: string, query: { search?: string; sectionId?: string; page?: string }) {
    const where: Prisma.StudentProfileWhereInput = { batchId: id };
    if (query.sectionId) where.sectionId = query.sectionId === 'none' ? null : query.sectionId;
    return this.page(where, query);
  }

  /** Active students of the batch's program who are not yet in any batch. */
  async candidates(id: string, query: { search?: string; page?: string }) {
    const batch = await this.batch(id);
    return this.page({ programId: batch.programId, batchId: null, status: 'ACTIVE' }, query);
  }

  /**
   * Assigns existing students by student number. Rows that cannot be assigned
   * are reported and do not stop the others.
   */
  async importStudents(id: string, studentNumbers: string[], sectionId: string | undefined, actorId: string) {
    const batch = await this.batch(id);
    const numbers = [...new Set(studentNumbers.map((n) => n.trim()).filter(Boolean))];
    if (!numbers.length) throw new BadRequestException('No student numbers were provided');

    const found = await this.prisma.studentProfile.findMany({
      where: { studentId: { in: numbers, mode: 'insensitive' } },
      include: { batch: { select: { name: true } } },
    });
    const byNumber = new Map(found.map((s) => [s.studentId.toLowerCase(), s]));
    const skipped: { studentId: string; reason: string }[] = [];
    const accepted: string[] = [];

    for (const number of numbers) {
      const student = byNumber.get(number.toLowerCase());
      const reason = !student
        ? 'No such student'
        : student.batchId === id
          ? 'Already in this batch'
          : student.batchId
            ? `Already in ${student.batch?.name}`
            : student.status !== 'ACTIVE'
              ? 'Student is not active'
              : student.programId && student.programId !== batch.programId
                ? 'Belongs to another program'
                : null;
      if (reason) skipped.push({ studentId: number, reason });
      else accepted.push(student!.id);
    }

    if (accepted.length) {
      await this.movements.assignBatch(
        { batchId: id, sectionId, studentProfileIds: accepted, reason: 'Batch import' },
        actorId,
      );
    }
    return { assigned: accepted.length, skipped };
  }

  async setStatus(id: string, status: BatchStatus, actorId: string) {
    const batch = await this.batch(id);
    if (batch.status === status) {
      throw new BadRequestException(`The batch is already ${status.toLowerCase()}`);
    }
    const updated = await this.prisma.batch.update({ where: { id }, data: { status } });
    await this.audit.record({
      userId: actorId,
      action: `academic.batch.${status === 'CLOSED' ? 'close' : 'activate'}`,
      entityType: 'Batch',
      entityId: id,
    });
    return updated;
  }

  private async batch(id: string) {
    const batch = await this.prisma.batch.findUnique({ where: { id } });
    if (!batch) throw new NotFoundException('Batch not found');
    return batch;
  }

  private async page(where: Prisma.StudentProfileWhereInput, query: { search?: string; page?: string }) {
    const page = Math.max(Number(query.page) || 1, 1);
    if (query.search?.trim()) {
      const contains = { contains: query.search.trim(), mode: 'insensitive' as const };
      where.OR = [{ studentId: contains }, { user: { firstName: contains } }, { user: { lastName: contains } }];
    }
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.studentProfile.count({ where }),
      this.prisma.studentProfile.findMany({
        where,
        select: {
          id: true,
          studentId: true,
          status: true,
          currentGpa: true,
          user: name,
          section: { select: { name: true } },
        },
        orderBy: { studentId: 'asc' },
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
    ]);
    return {
      data: rows.map(({ user, section, ...s }) => ({
        ...s,
        name: `${user.firstName} ${user.lastName}`,
        section: section?.name ?? null,
      })),
      meta: { page, limit: PAGE_SIZE, total, totalPages: Math.ceil(total / PAGE_SIZE) },
    };
  }
}
