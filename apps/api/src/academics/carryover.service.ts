import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { AttemptType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { closeGraded, dropRegistrations } from './course-registration.util';
import { bestAttempts, outstandingResults, publishedResults, Result } from './results.util';

const PAGE_SIZE = 20;
const person = { select: { firstName: true, lastName: true } } as const;

/** Failed courses, carryovers and retakes. Every attempt is its own record. */
@Injectable()
export class CarryoverService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Students who still have a failed course to make up. */
  async students(filters: { programId?: string; batchId?: string; search?: string }, page = 1) {
    const student: Prisma.StudentProfileWhereInput = {
      programId: filters.programId || undefined,
      batchId: filters.batchId || undefined,
      grades: { some: { status: 'PUBLISHED', points: { lte: 0 } } },
    };
    if (filters.search?.trim()) {
      const contains = { contains: filters.search.trim(), mode: 'insensitive' as const };
      student.OR = [{ studentId: contains }, { user: { firstName: contains } }, { user: { lastName: contains } }];
    }
    const candidates = await this.prisma.studentProfile.findMany({
      where: student,
      select: { id: true, studentId: true, user: person, academicProgram: { select: { code: true } } },
      orderBy: { studentId: 'asc' },
    });
    const [results, equivalencies] = await Promise.all([
      publishedResults(this.prisma, candidates.map((c) => c.id)),
      this.prisma.courseEquivalency.findMany(),
    ]);
    const rows = candidates.flatMap((c) => {
      const failed = outstandingResults(results.filter((r) => r.studentProfileId === c.id), equivalencies);
      if (!failed.length) return [];
      return [{
        id: c.id,
        studentId: c.studentId,
        name: `${c.user.firstName} ${c.user.lastName}`,
        program: c.academicProgram?.code ?? null,
        courses: failed.map((f) => f.course.code),
        credits: failed.reduce((n, f) => n + f.credits, 0),
      }];
    });
    const current = Math.max(page, 1);
    return {
      data: rows.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE),
      meta: { page: current, total: rows.length, totalPages: Math.ceil(rows.length / PAGE_SIZE) },
    };
  }

  async student(id: string) {
    const student = await this.prisma.studentProfile.findUnique({
      where: { id },
      select: { id: true, studentId: true, user: person, academicProgram: { select: { name: true } } },
    });
    if (!student) throw new NotFoundException('Student not found');

    const [results, equivalencies, registrations, policy] = await Promise.all([
      publishedResults(this.prisma, [id]),
      this.prisma.courseEquivalency.findMany({
        include: { course: true, equivalent: true },
      }),
      this.prisma.studentEnrollment.findMany({
        where: { studentProfileId: id },
        include: { course: true, semesterRef: true, invoice: true },
        orderBy: { enrolledAt: 'asc' },
      }),
      this.policy(),
    ]);
    const failed = outstandingResults(results, equivalencies);
    const options = (courseId: string) =>
      equivalencies.flatMap((e) => {
        const other = e.courseId === courseId ? e.equivalent : e.equivalentId === courseId ? e.course : null;
        return other?.active ? [{ id: other.id, label: `${other.code} ${other.title}` }] : [];
      });
    const course = (r: Result) => {
      const open = registrations.find(
        (x) =>
          x.status === 'REGISTERED' &&
          (x.courseId === r.courseId || x.replacesCourseId === r.courseId) &&
          !results.some((g) => g.courseId === x.courseId && (!x.semesterId || g.semesterId === x.semesterId)),
      );
      return {
        courseId: r.courseId,
        code: r.course.code,
        title: r.course.title,
        credits: r.credits,
        grade: r.grade,
        attempts: this.attempts(r.courseId, results, registrations),
        registeredIn: open ? (open.semesterRef?.name ?? 'No semester') : null,
        equivalents: options(r.courseId),
      };
    };

    // Every registration and result that belongs to a course ever failed or retaken.
    const tracked = new Set(
      [
        ...results.filter((r) => !r.passed).map((r) => r.courseId),
        ...registrations.filter((r) => r.attemptType !== 'REGULAR').map((r) => r.replacesCourseId ?? r.courseId),
      ],
    );
    const concerns = (courseId: string, replaces?: string | null) => tracked.has(replaces ?? courseId);
    const history = [
      ...registrations
        .filter((r) => concerns(r.courseId, r.replacesCourseId))
        .map((r) => {
          const result = results.find((x) => x.courseId === r.courseId && x.semesterId === r.semesterId);
          return {
            key: r.id,
            registrationId: r.id,
            code: r.course.code,
            semester: r.semesterRef?.name ?? null,
            type: r.attemptType,
            status: r.status,
            score: result?.score ?? null,
            grade: result?.grade ?? null,
            passed: result?.passed ?? null,
            fee: r.invoice?.amount ?? null,
            feeStatus: r.invoice?.status ?? null,
            cancellable: r.status === 'REGISTERED' && r.attemptType !== 'REGULAR' && !result,
          };
        }),
      // Results recorded without a registration, such as ones migrated from earlier records.
      ...results
        .filter((x) => concerns(x.courseId))
        .filter((x) => !registrations.some((r) => r.courseId === x.courseId && r.semesterId === x.semesterId))
        .map((x) => ({
          key: x.id,
          registrationId: null,
          code: x.course.code,
          semester: x.semester,
          type: null,
          status: 'COMPLETED',
          score: x.score,
          grade: x.grade,
          passed: x.passed,
          fee: null,
          feeStatus: null,
          cancellable: false,
        })),
    ];

    return {
      id: student.id,
      studentId: student.studentId,
      name: `${student.user.firstName} ${student.user.lastName}`,
      program: student.academicProgram?.name ?? null,
      maxAttempts: policy.maxCourseAttempts,
      outstanding: failed.map(course),
      improvable: policy.allowPassedRetake ? bestAttempts(results).filter((r) => r.passed).map(course) : [],
      history,
    };
  }

  async register(
    studentProfileId: string,
    input: { courseId: string; semesterId: string; offeringCourseId?: string },
    actorId: string,
  ) {
    const offered = input.offeringCourseId || input.courseId;
    const [semester, course, policy] = await Promise.all([
      this.prisma.semester.findUnique({ where: { id: input.semesterId } }),
      this.prisma.course.findUnique({ where: { id: offered } }),
      this.policy(),
    ]);
    if (!semester) throw new NotFoundException('Semester not found');
    if (!course || !course.active) throw new BadRequestException('Course not found or inactive');
    if (semester.status === 'COMPLETED' || semester.status === 'CLOSED') {
      throw new BadRequestException(`${semester.name} is ${semester.status.toLowerCase()}`);
    }
    if (offered !== input.courseId) {
      const equivalent = await this.prisma.courseEquivalency.findFirst({
        where: {
          OR: [
            { courseId: input.courseId, equivalentId: offered },
            { courseId: offered, equivalentId: input.courseId },
          ],
        },
      });
      if (!equivalent) throw new BadRequestException(`${course.code} is not equivalent to the failed course`);
    }

    const record = await this.prisma.$transaction(async (tx) => {
      // One carryover request per student at a time, so limits cannot be raced past.
      await tx.$queryRaw`SELECT id FROM student_profiles WHERE id = ${studentProfileId} FOR UPDATE`;
      const student = await tx.studentProfile.findUnique({ where: { id: studentProfileId } });
      if (!student) throw new NotFoundException('Student not found');
      if (student.status !== 'ACTIVE') throw new BadRequestException(`Student is ${student.status.toLowerCase()}`);
      const registered = await tx.semesterEnrollment.findFirst({
        where: { studentProfileId, semesterId: semester.id, status: 'ENROLLED' },
      });
      if (!registered) throw new BadRequestException(`Register the student for ${semester.name} first`);

      const results = await publishedResults(this.prisma, [studentProfileId]);
      const equivalencies = await tx.courseEquivalency.findMany();
      const failed = outstandingResults(results, equivalencies).some((r) => r.courseId === input.courseId);
      const passed = results.some((r) => r.courseId === input.courseId && r.passed);
      if (!failed && !(passed && policy.allowPassedRetake)) {
        throw new BadRequestException(
          passed ? 'Passed courses cannot be retaken under the current policy' : 'This course has not been failed',
        );
      }

      await closeGraded(tx, studentProfileId);
      const registrations = await tx.studentEnrollment.findMany({ where: { studentProfileId } });
      const open = registrations.find(
        (r) => r.status === 'REGISTERED' && [r.courseId, r.replacesCourseId].some((c) => c === input.courseId || c === offered),
      );
      if (open) throw new BadRequestException('The student is already registered for this course');
      const taken = this.attempts(input.courseId, results, registrations);
      if (policy.maxCourseAttempts && taken >= policy.maxCourseAttempts) {
        throw new BadRequestException(`All ${policy.maxCourseAttempts} attempts at this course have been used`);
      }
      const same = registrations.find((r) => r.courseId === offered && r.semesterId === semester.id);
      if (same && same.status !== 'DROPPED') {
        throw new BadRequestException(`${course.code} was already taken in ${semester.name}`);
      }

      // A paid fee left on a cancelled registration pays for this one.
      let invoiceId = same?.invoiceId ?? null;
      const fee = policy.retakeFlatFee + policy.retakeFeePerCredit * course.credits;
      if (!invoiceId && fee > 0) {
        const deadline = semester.registrationDeadline;
        const invoice = await tx.invoice.create({
          data: {
            studentProfileId,
            semesterId: semester.id,
            item: `${failed ? 'Carryover' : 'Retake'} fee: ${course.code}`,
            amount: fee,
            feeType: 'OTHER',
            dueDate: deadline && deadline > new Date() ? deadline : new Date(Date.now() + 30 * 86_400_000),
          },
        });
        invoiceId = invoice.id;
      }

      const data = {
        status: 'REGISTERED' as const,
        attemptType: failed ? AttemptType.CARRYOVER : AttemptType.RETAKE,
        attemptNumber: taken + 1,
        replacesCourseId: offered === input.courseId ? null : input.courseId,
        invoiceId,
      };
      return same
        ? tx.studentEnrollment.update({ where: { id: same.id }, data })
        : tx.studentEnrollment.create({
            data: { studentProfileId, courseId: offered, semesterId: semester.id, ...data },
          });
    });
    await this.trace('register', record.id, actorId, { courseId: offered, semesterId: semester.id });
    return record;
  }

  /**
   * Registers every course the student has failed and not yet made up. Returns how many
   * there were, and why any of them could not be registered.
   */
  async registerFailed(studentProfileId: string, semesterId: string, actorId: string) {
    const results = await publishedResults(this.prisma, [studentProfileId]);
    const failed = outstandingResults(results, await this.prisma.courseEquivalency.findMany());
    const refused: string[] = [];
    for (const { courseId, course } of failed) {
      try {
        await this.register(studentProfileId, { courseId, semesterId }, actorId);
      } catch (error) {
        if (!(error instanceof BadRequestException)) throw error;
        refused.push(`${course.code}: ${error.message}`);
      }
    }
    return { failed: failed.length, refused };
  }

  /** Withdraws a carryover that has no result yet. An unpaid fee is cancelled with it. */
  async cancel(id: string, actorId: string) {
    const registration = await this.prisma.studentEnrollment.findUnique({ where: { id } });
    if (!registration || registration.attemptType === 'REGULAR') {
      throw new NotFoundException('Carryover registration not found');
    }
    if (registration.status !== 'REGISTERED') {
      throw new BadRequestException('Only a current registration can be cancelled');
    }
    const graded = await this.prisma.assessmentGrade.findFirst({
      where: {
        studentProfileId: registration.studentProfileId,
        courseId: registration.courseId,
        semesterId: registration.semesterId,
      },
    });
    if (graded) throw new BadRequestException('A result has already been recorded for this attempt');

    const { refundNeeded } = await this.prisma.$transaction((tx) => dropRegistrations(tx, { id }));
    await this.trace('cancel', id, actorId);
    return { cancelled: true, refundNeeded };
  }

  private attempts(
    courseId: string,
    results: Result[],
    registrations: { courseId: string; replacesCourseId: string | null; status: string }[],
  ) {
    const registered = registrations.filter(
      (r) => r.status !== 'DROPPED' && (r.replacesCourseId ?? r.courseId) === courseId,
    ).length;
    return Math.max(registered, results.filter((r) => r.courseId === courseId).length);
  }

  private policy() {
    return this.prisma.registrationPolicy.upsert({ where: { id: 'default' }, update: {}, create: {} });
  }

  private async trace(action: string, entityId: string, userId: string, meta?: Prisma.InputJsonObject) {
    await this.audit.record({
      userId,
      action: `academic.carryover.${action}`,
      entityType: 'CourseRegistration',
      entityId,
      meta,
    });
  }
}
