import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { SemesterRegistrationService } from './semester-registration.service';

@Injectable()
export class SemesterEnrollmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly registrations: SemesterRegistrationService,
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

  /**
   * Preview students eligible for promotion, using cascading filters.
   * Finds ACTIVE students matching the given program/department/faculty,
   * optionally already enrolled in the source semester.
   * Returns paginated results (default 20 per page).
   */
  async previewPromotionStudents(filters: {
    programId?: string;
    departmentId?: string;
    facultyId?: string;
    fromSemesterId?: string;
    batchId?: string;
    shiftId?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(filters.page ?? 1, 1);
    const limit = Math.min(Math.max(filters.limit ?? 20, 1), 100);
    const where: Prisma.StudentProfileWhereInput = { status: 'ACTIVE' };

    if (filters.programId) {
      where.programId = filters.programId;
    } else if (filters.departmentId) {
      where.academicProgram = { departmentId: filters.departmentId };
    } else if (filters.facultyId) {
      where.academicProgram = { department: { facultyId: filters.facultyId } };
    }
    if (filters.batchId) where.batchId = filters.batchId;
    if (filters.shiftId) where.shiftId = filters.shiftId;

    const [total, students] = await this.prisma.$transaction([
      this.prisma.studentProfile.count({ where }),
      this.prisma.studentProfile.findMany({
        where,
        include: {
          user: { select: { firstName: true, lastName: true, email: true } },
          academicProgram: { select: { code: true, name: true, department: { select: { name: true, faculty: { select: { name: true } } } } } },
          semesterEnrollments: filters.fromSemesterId
            ? { where: { semesterId: filters.fromSemesterId }, take: 1 }
            : false,
        },
        orderBy: [{ academicProgram: { code: 'asc' } }, { yearOfStudy: 'asc' }, { studentId: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    const data = students.map((s) => ({
      id: s.id,
      studentId: s.studentId,
      firstName: s.user.firstName,
      lastName: s.user.lastName,
      yearOfStudy: s.yearOfStudy,
      program: s.academicProgram?.name ?? s.program,
      programCode: s.academicProgram?.code ?? null,
      department: s.academicProgram?.department?.name ?? s.department,
      faculty: s.academicProgram?.department?.faculty?.name ?? null,
      currentSemesterStatus: Array.isArray(s.semesterEnrollments)
        ? (s.semesterEnrollments[0]?.status ?? null)
        : null,
    }));

    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  /**
   * Bulk promote students from one semester to the next.
   *
   * Finds ACTIVE students matching the filters (program, department, faculty).
   * For each student:
   *   - If they have an ENROLLED semester enrollment in fromSemester, mark it COMPLETED
   *   - Create a new ENROLLED record in toSemester (skip if already exists)
   *   - Optionally increment yearOfStudy
   */
  async promote(
    fromSemesterId: string,
    toSemesterId: string,
    options?: { programId?: string; departmentId?: string; facultyId?: string; batchId?: string; shiftId?: string; incrementYear?: boolean },
    actorId?: string,
  ) {
    const [fromSem, toSem] = await Promise.all([
      this.prisma.semester.findUnique({ where: { id: fromSemesterId } }),
      this.prisma.semester.findUnique({ where: { id: toSemesterId } }),
    ]);
    if (!fromSem) throw new NotFoundException('Source semester not found');
    if (!toSem) throw new NotFoundException('Target semester not found');

    // Build student filter
    const where: Prisma.StudentProfileWhereInput = { status: 'ACTIVE' };
    if (options?.programId) {
      where.programId = options.programId;
    } else if (options?.departmentId) {
      where.academicProgram = { departmentId: options.departmentId };
    } else if (options?.facultyId) {
      where.academicProgram = { department: { facultyId: options.facultyId } };
    }
    if (options?.batchId) where.batchId = options.batchId;
    if (options?.shiftId) where.shiftId = options.shiftId;

    const students = await this.prisma.studentProfile.findMany({
      where,
      select: { id: true, yearOfStudy: true },
    });

    if (students.length === 0) {
      return { promoted: 0, skipped: 0, message: 'No eligible students found matching the filters' };
    }

    let promoted = 0;
    let skipped = 0;

    for (const student of students) {
      // Check if already in target semester
      const existingTarget = await this.prisma.semesterEnrollment.findUnique({
        where: { studentProfileId_semesterId: { studentProfileId: student.id, semesterId: toSemesterId } },
      });
      if (existingTarget) {
        skipped++;
        continue;
      }

      // Mark current (from) semester enrollment as COMPLETED if it exists
      const currentEnrollment = await this.prisma.semesterEnrollment.findUnique({
        where: { studentProfileId_semesterId: { studentProfileId: student.id, semesterId: fromSemesterId } },
      });
      if (currentEnrollment && currentEnrollment.status === 'ENROLLED') {
        await this.prisma.semesterEnrollment.update({
          where: { id: currentEnrollment.id },
          data: { status: 'COMPLETED' },
        });
      } else if (!currentEnrollment) {
        // Create the from-semester record as COMPLETED (retroactive)
        await this.prisma.semesterEnrollment.create({
          data: { studentProfileId: student.id, semesterId: fromSemesterId, status: 'COMPLETED' },
        });
      }

      // Enroll in target semester
      await this.prisma.semesterEnrollment.create({
        data: { studentProfileId: student.id, semesterId: toSemesterId, status: 'ENROLLED' },
      });

      // Increment yearOfStudy
      if (options?.incrementYear) {
        await this.prisma.studentProfile.update({
          where: { id: student.id },
          data: { yearOfStudy: (student.yearOfStudy ?? 1) + 1 },
        });
      }

      // Also mark course enrollments from the source semester as COMPLETED
      await this.prisma.studentEnrollment.updateMany({
        where: { studentProfileId: student.id, semesterId: fromSemesterId, status: 'REGISTERED' },
        data: { status: 'COMPLETED' },
      });

      promoted++;
    }

    await this.audit.record({
      userId: actorId,
      action: 'academic.semesterEnrollment.bulkPromote',
      entityType: 'Semester',
      entityId: toSemesterId,
      meta: { fromSemesterId, toSemesterId, promoted, skipped, ...options },
    });

    return {
      promoted,
      skipped,
      fromSemester: fromSem.name,
      toSemester: toSem.name,
      message: `${promoted} student(s) promoted from ${fromSem.name} to ${toSem.name}. ${skipped} already enrolled (skipped).`,
    };
  }
}
