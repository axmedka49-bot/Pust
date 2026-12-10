import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { SemesterEnrollmentService } from './semester-enrollment.service';

const PASS_SCORE = 40;
import { studentCurriculum } from './curriculum.util';

@Injectable()
export class AcademicOperationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly semesterEnrollments: SemesterEnrollmentService,
  ) {}

  // ------------------------------------------------------------- Registration
  async listRegistrations(filters: { semesterId?: string; status?: string; courseId?: string; programId?: string }) {
    const where: Record<string, unknown> = {};
    if (filters.semesterId) where.semesterId = filters.semesterId;
    if (filters.status) where.status = filters.status;
    if (filters.courseId) where.courseId = filters.courseId;
    if (filters.programId) where.studentProfile = { programId: filters.programId };
    const data = await this.prisma.studentEnrollment.findMany({
      where,
      include: {
        studentProfile: { include: { user: true } },
        course: true,
        semesterRef: true,
      },
      orderBy: { enrolledAt: 'desc' },
      take: 200,
    });
    return { data };
  }

  async enroll(studentProfileId: string, courseId: string, semesterId?: string, actorId?: string) {
    const student = await this.prisma.studentProfile.findUnique({ where: { id: studentProfileId } });
    if (!student) throw new NotFoundException('Student not found');
    const course = await this.prisma.course.findUnique({ where: { id: courseId } });
    if (!course) throw new NotFoundException('Course not found');

    // Registering for a course in a semester requires being cleared for that semester.
    if (semesterId) await this.semesterEnrollments.enroll(studentProfileId, semesterId, actorId);

    const registration = await this.prisma.studentEnrollment.upsert({
      where: { studentProfileId_courseId: { studentProfileId, courseId } },
      update: { status: 'REGISTERED', semesterId: semesterId ?? undefined },
      create: {
        studentProfileId,
        courseId,
        status: 'REGISTERED',
        semesterId: semesterId ?? undefined,
      },
    });
    await this.audit.record({ userId: actorId, action: 'academic.enroll', entityType: 'StudentEnrollment', meta: { courseId } });
    return registration;
  }

  async drop(enrollmentId: string, actorId?: string) {
    const e = await this.prisma.studentEnrollment.findUnique({ where: { id: enrollmentId } });
    if (!e) throw new NotFoundException('Registration not found');
    if (e.status === 'DROPPED') throw new BadRequestException('Already dropped');
    const dropped = await this.prisma.studentEnrollment.update({
      where: { id: enrollmentId },
      data: { status: 'DROPPED' },
    });
    await this.audit.record({ userId: actorId, action: 'academic.drop', entityType: 'StudentEnrollment', entityId: enrollmentId });
    return dropped;
  }

  /** Enroll every ACTIVE student of a program into one or more courses at once. */
  async enrollBulk(programId: string, courseIds: string[], semesterId?: string, actorId?: string) {
    if (!programId) throw new BadRequestException('Program is required');
    if (!courseIds?.length) throw new BadRequestException('Select at least one course');

    const program = await this.prisma.program.findUnique({ where: { id: programId } });
    if (!program) throw new NotFoundException('Program not found');

    const courses = await this.prisma.course.findMany({ where: { id: { in: courseIds } }, select: { id: true } });
    if (courses.length !== courseIds.length) throw new NotFoundException('One or more courses not found');

    const students = await this.prisma.studentProfile.findMany({
      where: { programId, status: 'ACTIVE' },
      select: { id: true },
    });
    if (students.length === 0) {
      throw new BadRequestException('No active students in this program');
    }

    let created = 0;
    let reactivated = 0;
    let blocked = 0;
    for (const s of students) {
      if (semesterId) {
        try {
          await this.semesterEnrollments.enroll(s.id, semesterId, actorId);
        } catch (error) {
          if (!(error instanceof BadRequestException)) throw error;
          blocked += 1;
          continue;
        }
      }
      for (const courseId of courseIds) {
        const existing = await this.prisma.studentEnrollment.findUnique({
          where: { studentProfileId_courseId: { studentProfileId: s.id, courseId } },
        });
        if (existing) {
          if (existing.status !== 'REGISTERED') {
            await this.prisma.studentEnrollment.update({
              where: { id: existing.id },
              data: { status: 'REGISTERED', semesterId: semesterId ?? undefined },
            });
            reactivated += 1;
          }
          // Already REGISTERED → skip: a student can never be enrolled in the same course twice.
        } else {
          await this.prisma.studentEnrollment.create({
            data: { studentProfileId: s.id, courseId, status: 'REGISTERED', semesterId: semesterId ?? undefined },
          });
          created += 1;
        }
      }
    }

    await this.audit.record({
      userId: actorId,
      action: 'academic.enroll.bulk',
      entityType: 'StudentEnrollment',
      meta: { programId, courseIds, semesterId, students: students.length, created, reactivated, blocked },
    });
    return { students: students.length, courses: courseIds.length, created, reactivated, blocked };
  }

  // ------------------------------------------------------------ Graduation audit
  private async auditStudent(student: { id: string; studentId: string; programId: string | null; user?: { firstName: string; lastName: string } }) {
    const program = student.programId
      ? await this.prisma.program.findUnique({
          where: { id: student.programId },
        })
      : null;

    const completed = await this.completedAtIds(student.id);
    const enrolled = await this.prisma.studentEnrollment.count({ where: { studentProfileId: student.id, status: 'REGISTERED' } });

    let requiredCount = 0;
    let completedRequired = 0;
    const missingCourses: string[] = [];
    const earnedCredits = await this.creditsEarned(student.id);

    for (const pc of (await studentCurriculum(this.prisma, student.id)).filter((c) => c.required)) {
      requiredCount += 1;
      if (completed.has(pc.courseId)) completedRequired += 1;
      else missingCourses.push(pc.course.code);
    }

    const requirementMet = earnedCredits >= (program?.creditRequirement ?? 0) && missingCourses.length === 0;
    const requirements = {
      totalRequiredCourses: requiredCount,
      completedRequiredCourses: completedRequired,
      missingCourses,
      earnedCredits,
      requiredCredits: program?.creditRequirement ?? 0,
      earnedCreditsMet: earnedCredits >= (program?.creditRequirement ?? 0),
    };

    return {
      id: student.id,
      studentId: student.studentId,
      name: student.user ? `${student.user.firstName} ${student.user.lastName}` : student.studentId,
      program: program?.name ?? null,
      currentRegistrations: enrolled,
      requirements,
      eligible: requirementMet,
    };
  }

  private async creditsEarned(studentId: string) {
    const results = await this.prisma.courseResult.findMany({
      where: { studentProfileId: studentId },
      include: { course: true },
    });
    const seen = new Set<string>();
    let credits = 0;
    for (const r of results) {
      if ((r.score ?? 0) < PASS_SCORE) continue;
      if (seen.has(r.courseId)) continue;
      seen.add(r.courseId);
      credits += r.course.credits;
    }
    return credits;
  }

  private async completedAtIds(studentId: string) {
    const results = await this.prisma.courseResult.findMany({ where: { studentProfileId: studentId } });
    return new Set(results.filter((r) => (r.score ?? 0) >= PASS_SCORE).map((r) => r.courseId));
  }

  async auditAll(programId?: string) {
    const where = programId ? { programId } : {};
    const students = await this.prisma.studentProfile.findMany({
      where,
      include: { user: true },
      orderBy: { studentId: 'asc' },
    });
    const audits = [];
    for (const s of students) {
      audits.push(await this.auditStudent(s));
    }
    const total = audits.length;
    const eligible = audits.filter((a) => a.eligible).length;
    return { data: audits, meta: { total, eligible, ineligible: total - eligible } };
  }

  async auditStudentById(studentId: string) {
    const s = await this.prisma.studentProfile.findUnique({ where: { id: studentId }, include: { user: true } });
    if (!s) throw new NotFoundException('Student not found');
    return this.auditStudent(s);
  }
}