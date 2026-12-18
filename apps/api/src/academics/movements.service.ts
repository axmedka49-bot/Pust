import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { MovementType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { FinanceService } from '../finance/finance.service';
import { AssignBatchDto, ChangeShiftDto, MoveSemesterDto } from './movements.dto';

const PAGE_SIZE = 20;
import { closeGraded, dropRegistrations } from './course-registration.util';

@Injectable()
export class MovementsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly finance: FinanceService,
  ) {}

  async students(filters: { search?: string; programId?: string; batchId?: string; shiftId?: string; page: number }) {
    const page = Math.max(filters.page, 1);
    const where: Prisma.StudentProfileWhereInput = {
      status: 'ACTIVE',
      programId: filters.programId || undefined,
      batchId: filters.batchId || undefined,
      shiftId: filters.shiftId || undefined,
    };
    if (filters.search) {
      const contains = { contains: filters.search, mode: 'insensitive' as const };
      where.OR = [{ studentId: contains }, { user: { firstName: contains } }, { user: { lastName: contains } }];
    }

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.studentProfile.count({ where }),
      this.prisma.studentProfile.findMany({
        where,
        include: {
          user: { select: { firstName: true, lastName: true } },
          academicProgram: { select: { code: true } },
          batch: { select: { name: true } },
          shift: { select: { name: true } },
          semesterEnrollments: {
            where: { status: 'ENROLLED' },
            include: { semester: { select: { name: true } } },
            orderBy: { semester: { startDate: 'desc' } },
            take: 1,
          },
        },
        orderBy: { studentId: 'asc' },
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
    ]);

    return {
      data: rows.map((s) => ({
        id: s.id,
        studentId: s.studentId,
        name: `${s.user.firstName} ${s.user.lastName}`,
        program: s.academicProgram?.code ?? s.program,
        batch: s.batch?.name ?? null,
        shift: s.shift?.name ?? null,
        semester: s.semesterEnrollments[0]?.semester.name ?? null,
      })),
      meta: { page, limit: PAGE_SIZE, total, totalPages: Math.ceil(total / PAGE_SIZE) },
    };
  }

  history() {
    return this.prisma.studentMovement.findMany({
      include: {
        studentProfile: { select: { studentId: true, user: { select: { firstName: true, lastName: true } } } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async changeShift(dto: ChangeShiftDto, actorId: string) {
    const shift = await this.prisma.shift.findUnique({ where: { id: dto.shiftId } });
    if (!shift || !shift.active) throw new BadRequestException('Shift not found or inactive');
    const students = await this.load(dto.studentProfileIds);
    const moving = students.filter((s) => s.shiftId !== shift.id);

    await this.prisma.$transaction([
      this.prisma.studentProfile.updateMany({
        where: { id: { in: moving.map((s) => s.id) } },
        data: { shiftId: shift.id },
      }),
      this.record(MovementType.SHIFT, moving.map((s) => [s.id, s.shift?.name]), shift.name, dto.reason, actorId),
    ]);
    return this.done('shift', shift.id, moving.length, students.length, actorId);
  }

  /**
   * Puts students in a batch, optionally in one of its sections. The batch row is
   * locked so that two requests cannot both fill the last free places.
   */
  async assignBatch(dto: AssignBatchDto, actorId: string) {
    const students = await this.load(dto.studentProfileIds);
    const { batch, moved } = await this.prisma.$transaction(async (tx) => {
      const batch = await this.lockBatch(tx, dto.batchId);
      const section = dto.sectionId ? await this.section(tx, batch.id, dto.sectionId) : null;

      const wrong = students.filter((s) => s.programId && s.programId !== batch.programId);
      if (wrong.length) {
        throw new BadRequestException(`Not in the program of this batch: ${this.numbers(wrong)}`);
      }
      const inactive = students.filter((s) => s.status !== 'ACTIVE');
      if (inactive.length) throw new BadRequestException(`Not active students: ${this.numbers(inactive)}`);

      const joining = students.filter((s) => s.batchId !== batch.id);
      const placing = section ? students.filter((s) => s.sectionId !== section.id) : [];
      await this.checkRoom(tx, 'batch', batch.id, batch.capacity, joining.length);
      if (section) await this.checkRoom(tx, 'section', section.id, section.capacity, placing.length);

      const changed = [...new Set([...joining, ...placing])];
      await tx.studentProfile.updateMany({
        where: { id: { in: joining.map((s) => s.id) } },
        data: { batchId: batch.id, programId: batch.programId, sectionId: null },
      });
      // A student who already follows a curriculum keeps it, whatever batch they join.
      if (batch.curriculumId) {
        await tx.studentProfile.updateMany({
          where: { id: { in: joining.map((s) => s.id) }, curriculumId: null },
          data: { curriculumId: batch.curriculumId },
        });
      }
      if (section) {
        await tx.studentProfile.updateMany({
          where: { id: { in: placing.map((s) => s.id) } },
          data: { sectionId: section.id },
        });
      }
      await tx.studentMovement.createMany({
        data: changed.map((s) => ({
          studentProfileId: s.id,
          type: s.batchId === batch.id ? MovementType.SECTION : MovementType.BATCH,
          fromLabel: s.batchId === batch.id ? s.section?.name : s.batch?.name,
          toLabel: s.batchId === batch.id ? section!.name : batch.name,
          reason: dto.reason,
          createdBy: actorId,
        })),
      });
      return { batch, moved: changed.length };
    });
    return this.done('batch', batch.id, moved, students.length, actorId);
  }

  /** Moves members of a batch between its sections; a null section unassigns them. */
  async setSection(batchId: string, ids: string[], sectionId: string | null, actorId: string) {
    const students = await this.members(batchId, ids);
    const moved = await this.prisma.$transaction(async (tx) => {
      await this.lockBatch(tx, batchId);
      const section = sectionId ? await this.section(tx, batchId, sectionId) : null;
      const moving = students.filter((s) => s.sectionId !== sectionId);
      if (section) await this.checkRoom(tx, 'section', section.id, section.capacity, moving.length);

      await tx.studentProfile.updateMany({
        where: { id: { in: moving.map((s) => s.id) } },
        data: { sectionId },
      });
      await tx.studentMovement.createMany({
        data: moving.map((s) => ({
          studentProfileId: s.id,
          type: MovementType.SECTION,
          fromLabel: s.section?.name,
          toLabel: section?.name ?? 'No section',
          createdBy: actorId,
        })),
      });
      return moving.length;
    });
    return this.done('section', sectionId ?? batchId, moved, students.length, actorId);
  }

  async removeFromBatch(batchId: string, ids: string[], reason: string | undefined, actorId: string) {
    const students = await this.members(batchId, ids);
    await this.prisma.$transaction(async (tx) => {
      await this.lockBatch(tx, batchId);
      await tx.studentProfile.updateMany({
        where: { id: { in: students.map((s) => s.id) } },
        data: { batchId: null, sectionId: null },
      });
      await tx.studentMovement.createMany({
        data: students.map((s) => ({
          studentProfileId: s.id,
          type: MovementType.BATCH,
          fromLabel: s.batch?.name,
          toLabel: 'No batch',
          reason,
          createdBy: actorId,
        })),
      });
    });
    return this.done('batch-removal', batchId, students.length, students.length, actorId);
  }

  private async lockBatch(tx: Prisma.TransactionClient, id: string) {
    await tx.$queryRaw`SELECT id FROM batches WHERE id = ${id} FOR UPDATE`;
    const batch = await tx.batch.findUnique({ where: { id } });
    if (!batch) throw new NotFoundException('Batch not found');
    if (batch.status === 'CLOSED') throw new BadRequestException(`${batch.name} is closed`);
    return batch;
  }

  private async section(tx: Prisma.TransactionClient, batchId: string, id: string) {
    const section = await tx.batchSection.findUnique({ where: { id } });
    if (!section || section.batchId !== batchId) {
      throw new BadRequestException('That section does not belong to the batch');
    }
    return section;
  }

  private async checkRoom(
    tx: Prisma.TransactionClient,
    kind: 'batch' | 'section',
    id: string,
    capacity: number | null,
    adding: number,
  ) {
    if (!capacity || !adding) return;
    const taken = await tx.studentProfile.count({
      where: kind === 'batch' ? { batchId: id } : { sectionId: id },
    });
    if (taken + adding > capacity) {
      throw new BadRequestException(
        `The ${kind} has ${Math.max(capacity - taken, 0)} free places; ${adding} students were selected`,
      );
    }
  }

  private async members(batchId: string, ids: string[]) {
    const students = await this.load(ids);
    const outside = students.filter((s) => s.batchId !== batchId);
    if (outside.length) throw new BadRequestException(`Not in this batch: ${this.numbers(outside)}`);
    return students;
  }

  private numbers(students: { studentId: string }[]) {
    return students.map((s) => s.studentId).join(', ');
  }

  /**
   * Moves individual students (repeating, deferring, returning). Unlike bulk
   * promotion, the source semester is withdrawn rather than completed.
   */
  async moveSemester(dto: MoveSemesterDto, actorId: string) {
    const { fromSemesterId, toSemesterId } = dto;
    if (fromSemesterId === toSemesterId) throw new BadRequestException('Choose two different semesters');
    const [from, to] = await Promise.all([
      this.prisma.semester.findUnique({ where: { id: fromSemesterId } }),
      this.prisma.semester.findUnique({ where: { id: toSemesterId } }),
    ]);
    if (!from || !to) throw new NotFoundException('Semester not found');

    const students = await this.load(dto.studentProfileIds);
    const current = await this.prisma.semesterEnrollment.findMany({
      where: { semesterId: fromSemesterId, status: 'ENROLLED', studentProfileId: { in: students.map((s) => s.id) } },
    });
    const moving = current.map((e) => e.studentProfileId);
    if (!moving.length) throw new BadRequestException(`None of these students are enrolled in ${from.name}`);

    await this.prisma.$transaction([
      this.prisma.semesterEnrollment.updateMany({
        where: { id: { in: current.map((e) => e.id) } },
        data: { status: 'WITHDRAWN', withdrawnAt: new Date() },
      }),
      ...moving.map((studentProfileId) =>
        this.prisma.semesterEnrollment.upsert({
          where: { studentProfileId_semesterId: { studentProfileId, semesterId: toSemesterId } },
          update: { status: 'ENROLLED', withdrawnAt: null },
          create: {
            studentProfileId,
            semesterId: toSemesterId,
            semesterNumber: current.find((e) => e.studentProfileId === studentProfileId)?.semesterNumber,
          },
        }),
      ),
      this.record(MovementType.SEMESTER, moving.map((id) => [id, from.name]), to.name, dto.reason, actorId),
    ]);
    await this.prisma.$transaction(async (tx) => {
      for (const studentProfileId of moving) await closeGraded(tx, studentProfileId);
      await dropRegistrations(tx, {
        studentProfileId: { in: moving },
        semesterId: fromSemesterId,
        status: 'REGISTERED',
      });
    });
    // Fees follow the student: the semester they left is cancelled if unpaid, the one they entered is billed.
    for (const studentProfileId of moving) {
      await this.finance.onWithdrawal(studentProfileId, fromSemesterId, actorId).catch(() => undefined);
      await this.finance.autoBill(studentProfileId, toSemesterId, actorId).catch(() => undefined);
    }
    return this.done('semester', to.id, moving.length, students.length, actorId);
  }

  private async load(ids: string[]) {
    const unique = [...new Set(ids)];
    const students = await this.prisma.studentProfile.findMany({
      where: { id: { in: unique } },
      include: { shift: true, batch: true, section: true },
    });
    if (students.length !== unique.length) throw new NotFoundException('One or more students were not found');
    return students;
  }

  private record(
    type: MovementType,
    rows: [studentProfileId: string, from: string | undefined][],
    toLabel: string,
    reason: string | undefined,
    createdBy: string,
  ) {
    return this.prisma.studentMovement.createMany({
      data: rows.map(([studentProfileId, fromLabel]) => ({
        studentProfileId,
        type,
        fromLabel,
        toLabel,
        reason,
        createdBy,
      })),
    });
  }

  private async done(kind: string, targetId: string, moved: number, selected: number, actorId: string) {
    await this.audit.record({
      userId: actorId,
      action: `academic.movement.${kind}`,
      entityType: kind,
      entityId: targetId,
      meta: { moved, selected },
    });
    return { moved, skipped: selected - moved };
  }
}
