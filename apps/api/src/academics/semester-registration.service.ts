import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, Semester } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ClearanceService } from '../finance/clearance.service';
import { FinanceService } from '../finance/finance.service';
import { studentCurriculum } from './curriculum.util';

const PAGE_SIZE = 20;
const BULK_LIMIT = 2000;

export interface RegistrationFilters {
  facultyId?: string;
  departmentId?: string;
  programId?: string;
  batchId?: string;
  sectionId?: string;
  search?: string;
  registered?: string;
}

export interface RegisterOptions {
  /** Also register the compulsory courses of the student's curriculum. */
  registerCourses?: boolean;
  /** Register despite an uncleared balance, recording why. */
  overrideReason?: string;
}

const studentInclude = {
  user: { select: { firstName: true, lastName: true } },
  academicProgram: { select: { code: true, totalSemesters: true } },
  batch: { select: { name: true } },
  classMemberships: { select: { semesterId: true, section: { select: { name: true } } } },
  semesterEnrollments: {
    select: {
      id: true,
      semesterId: true,
      status: true,
      semesterNumber: true,
      semester: { select: { type: true, startDate: true } },
      progressions: { where: { executedAt: { not: null } }, select: { decision: true } },
    },
  },
} satisfies Prisma.StudentProfileInclude;

type Student = Prisma.StudentProfileGetPayload<{ include: typeof studentInclude }>;

const classOf = (s: Student, semesterId: string) =>
  s.classMemberships.find((m) => m.semesterId === semesterId)?.section.name ?? null;

/** Registering students for a semester. Separate from batch membership. */
import { closeGraded, dropRegistrations, registerCourse } from './course-registration.util';
import { unseat } from './class.util';
import { CarryoverService } from './carryover.service';
import { outstandingResults, publishedResults } from './results.util';

@Injectable()
export class SemesterRegistrationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly clearance: ClearanceService,
    private readonly finance: FinanceService,
    private readonly carryover: CarryoverService,
  ) {}

  policy() {
    return this.prisma.registrationPolicy.upsert({ where: { id: 'default' }, update: {}, create: {} });
  }

  async setPolicy(data: Prisma.RegistrationPolicyUpdateInput, actorId: string) {
    await this.policy();
    const policy = await this.prisma.registrationPolicy.update({ where: { id: 'default' }, data });
    await this.audit.record({
      userId: actorId,
      action: 'academic.registration.policy',
      entityType: 'RegistrationPolicy',
      entityId: 'default',
      meta: data as Prisma.InputJsonObject,
    });
    return policy;
  }

  async candidates(semesterId: string, filters: RegistrationFilters, page = 1) {
    const semester = await this.semester(semesterId);
    const where = this.where(semesterId, filters);
    const current = Math.max(page, 1);
    const [total, students, registered] = await Promise.all([
      this.prisma.studentProfile.count({ where }),
      this.prisma.studentProfile.findMany({
        where,
        include: studentInclude,
        orderBy: { studentId: 'asc' },
        skip: (current - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
      this.prisma.semesterEnrollment.count({
        where: { semesterId, status: { not: 'WITHDRAWN' }, studentProfile: this.where(semesterId, { ...filters, registered: undefined }) },
      }),
    ]);
    const data = await this.assess(semester, students);
    return { data, meta: { page: current, limit: PAGE_SIZE, total, totalPages: Math.ceil(total / PAGE_SIZE), registered } };
  }

  async register(semesterId: string, ids: string[], options: RegisterOptions, actorId?: string) {
    const semester = await this.semester(semesterId);
    const unique = [...new Set(ids)];
    const students = await this.prisma.studentProfile.findMany({
      where: { id: { in: unique } },
      include: studentInclude,
      orderBy: { studentId: 'asc' },
    });
    if (students.length !== unique.length) throw new NotFoundException('One or more students were not found');
    return this.commit(semester, students, options, actorId);
  }

  /** Registers every eligible student matching the filters who is not yet registered. */
  async registerMatching(
    semesterId: string,
    filters: RegistrationFilters,
    options: Pick<RegisterOptions, 'registerCourses'>,
    actorId: string,
  ) {
    if (!filters.programId && !filters.departmentId && !filters.facultyId && !filters.batchId) {
      throw new BadRequestException('Choose a faculty, department, program or batch first');
    }
    const semester = await this.semester(semesterId);
    const where = this.where(semesterId, { ...filters, registered: 'no' });
    const count = await this.prisma.studentProfile.count({ where });
    if (count > BULK_LIMIT) {
      throw new BadRequestException(`${count} students match. Narrow the filters to at most ${BULK_LIMIT}`);
    }
    const students = await this.prisma.studentProfile.findMany({
      where,
      include: studentInclude,
      orderBy: { studentId: 'asc' },
    });
    // Waiving a balance is a per-student decision, so bulk runs never override.
    return this.commit(semester, students, { registerCourses: options.registerCourses }, actorId);
  }

  async withdraw(id: string, reason: string, actorId: string) {
    const record = await this.prisma.semesterEnrollment.findUnique({ where: { id } });
    if (!record) throw new NotFoundException('Registration not found');
    if (record.status !== 'ENROLLED') throw new BadRequestException('Only a current registration can be withdrawn');

    await this.prisma.$transaction(async (tx) => {
      await tx.semesterEnrollment.update({
        where: { id },
        data: { status: 'WITHDRAWN', withdrawnAt: new Date() },
      });
      await unseat(tx, [record.studentProfileId], actorId, { where: { semesterId: record.semesterId }, reason });
      await closeGraded(tx, record.studentProfileId);
      await dropRegistrations(tx, {
        studentProfileId: record.studentProfileId,
        semesterId: record.semesterId,
        status: 'REGISTERED',
      });
    });
    await this.audit.record({
      userId: actorId,
      action: 'academic.registration.withdraw',
      entityType: 'SemesterRegistration',
      entityId: id,
      meta: { reason },
    });
    const billing = await this.finance.onWithdrawal(record.studentProfileId, record.semesterId, actorId).catch(() => null);
    return { withdrawn: true, billing };
  }

  // ------------------------------------------------------------ internals

  private async commit(semester: Semester, students: Student[], options: RegisterOptions, actorId?: string) {
    const reason = options.overrideReason?.trim();
    const assessed = await this.assess(semester, students);
    const failed: { studentId: string; reason: string }[] = [];
    let registered = 0;
    let courses = 0;

    for (const [index, student] of students.entries()) {
      const result = assessed[index];
      const blocking = result.issues.filter((i) => !(i.overridable && reason));
      if (blocking.length) {
        failed.push({ studentId: student.studentId, reason: blocking.map((i) => i.message).join('; ') });
        continue;
      }
      const data = {
        status: 'ENROLLED' as const,
        semesterNumber: result.semesterNumber,
        batchName: student.batch?.name ?? null,
        sectionName: classOf(student, semester.id),
        registeredBy: actorId,
        overrideReason: result.issues.length ? reason : null,
        enrolledAt: new Date(),
        withdrawnAt: null,
      };
      try {
        courses += await this.prisma.$transaction(async (tx) => {
          const existing = student.semesterEnrollments.find((e) => e.semesterId === semester.id);
          if (existing) {
            // Only a withdrawn registration may be reopened; the guard stops a concurrent double.
            const { count } = await tx.semesterEnrollment.updateMany({
              where: { id: existing.id, status: 'WITHDRAWN' },
              data,
            });
            if (!count) throw new BadRequestException('Already registered');
          } else {
            await tx.semesterEnrollment.create({
              data: { studentProfileId: student.id, semesterId: semester.id, ...data },
            });
          }
          // Summer courses are chosen one by one, not taken from the curriculum.
          return options.registerCourses && semester.type === 'REGULAR'
            ? this.addCourses(tx, student.id, semester.id, result.semesterNumber)
            : 0;
        });
        registered++;
        // Beyond the last semester there is nothing new to take, only what was failed.
        if (result.extra && options.registerCourses && semester.type === 'REGULAR') {
          const retakes = await this.carryover.registerFailed(student.id, semester.id, actorId ?? '');
          courses += retakes.failed - retakes.refused.length;
        }
        // Billing must never undo a registration that already succeeded.
        await this.finance.autoBill(student.id, semester.id, actorId).catch(() => undefined);
      } catch (error) {
        const duplicate = error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
        if (!duplicate && !(error instanceof BadRequestException)) throw error;
        failed.push({ studentId: student.studentId, reason: 'Already registered' });
      }
    }

    await this.audit.record({
      userId: actorId,
      action: 'academic.registration.register',
      entityType: 'Semester',
      entityId: semester.id,
      meta: { registered, failed: failed.length, courses, overrideReason: reason ?? null },
    });
    return { registered, courses, failed };
  }

  /** Compulsory curriculum courses of this program semester that the student has no record of. */
  private async addCourses(tx: Prisma.TransactionClient, studentProfileId: string, semesterId: string, number: number) {
    const wanted = (await studentCurriculum(this.prisma, studentProfileId))
      .filter((e) => e.required && e.semesterNumber === number)
      .map((e) => e.courseId);
    if (!wanted.length) return 0;
    let added = 0;
    for (const courseId of wanted) {
      const { state } = await registerCourse(tx, studentProfileId, courseId, semesterId);
      if (state === 'created' || state === 'reactivated') added++;
    }
    return added;
  }

  /** Works out, for each student, the semester they would enter and what stands in the way. */
  private async assess(semester: Semester, students: Student[]) {
    const policy = await this.policy();
    const clearances = await this.clearance.evaluate(students.map((s) => s.id), 'REGISTRATION');
    const [results, equivalencies] = await Promise.all([
      publishedResults(this.prisma, students.map((s) => s.id)),
      this.prisma.courseEquivalency.findMany(),
    ]);
    const today = new Date(new Date().toISOString().slice(0, 10));

    const shared: string[] = [];
    if (semester.status === 'COMPLETED' || semester.status === 'CLOSED') {
      shared.push(`${semester.name} is ${semester.status.toLowerCase()}`);
    } else if (policy.enforceRegistrationWindow) {
      if (semester.registrationOpens && today < semester.registrationOpens) shared.push('Registration has not opened');
      if (semester.registrationDeadline && today > semester.registrationDeadline) shared.push('Registration has closed');
    }

    return students.map((s) => {
      const existing = s.semesterEnrollments.find((e) => e.semesterId === semester.id);
      // Summer sessions never move a student forward.
      const earlier = s.semesterEnrollments
        .filter((e) => e.semesterId !== semester.id && e.status !== 'WITHDRAWN' && e.semester.type === 'REGULAR')
        .sort((a, b) => +a.semester.startDate - +b.semester.startDate);
      // Older rows have no number, so fall back to counting semesters attended.
      const numbers = earlier.flatMap((e) => e.semesterNumber ?? []);
      const reached = numbers.length ? Math.max(...numbers) : earlier.length;
      const repeating = earlier.at(-1)?.progressions.some((p) => p.decision === 'REPEAT');
      const summer = semester.type === 'SUMMER';
      const next = summer ? Math.max(reached, 1) : repeating ? Math.max(reached, 1) : reached + 1;
      const registered = Boolean(existing && existing.status !== 'WITHDRAWN');
      // A student who still has a failed course may register after the last semester to make it up.
      const total = s.academicProgram?.totalSemesters;
      const extra =
        !summer &&
        total !== undefined &&
        next > total &&
        outstandingResults(results.filter((r) => r.studentProfileId === s.id), equivalencies).length > 0;
      const semesterNumber = registered ? (existing!.semesterNumber ?? next) : extra ? total! : next;
      const clear = clearances.get(s.id)!;
      const balance = clear.balance;

      const issues: { message: string; overridable?: boolean }[] = [];
      if (registered) {
        issues.push({ message: 'Already registered' });
      } else {
        issues.push(...shared.map((message) => ({ message })));
        if (s.status !== 'ACTIVE') issues.push({ message: `Student is ${s.status.toLowerCase()}` });
        if (!s.academicProgram) issues.push({ message: 'No program' });
        else if (!summer && semesterNumber > s.academicProgram.totalSemesters) {
          issues.push({ message: 'All program semesters are already taken' });
        }
        if (policy.requireBatch && !s.batchId) issues.push({ message: 'Not in a batch' });
        if (clear.blocked) {
          const why = clear.status === 'UNDER_REVIEW' ? `Payment under review${clear.note ? `: ${clear.note}` : ''}` : `Balance of ${balance.toFixed(2)} owed`;
          issues.push({ message: `Not financially cleared. ${why}`, overridable: true });
        }
      }

      return {
        id: s.id,
        studentId: s.studentId,
        name: `${s.user.firstName} ${s.user.lastName}`,
        program: s.academicProgram?.code ?? null,
        batch: s.batch?.name ?? null,
        section: classOf(s, semester.id),
        registrationId: existing?.id ?? null,
        registrationStatus: existing?.status ?? null,
        semesterNumber,
        balance,
        clearance: clear.status,
        extra,
        issues,
        eligible: !issues.length,
      };
    });
  }

  private where(semesterId: string, f: RegistrationFilters): Prisma.StudentProfileWhereInput {
    const where: Prisma.StudentProfileWhereInput = {
      programId: f.programId || undefined,
      batchId: f.batchId || undefined,
      classMemberships: f.sectionId ? { some: { sectionId: f.sectionId } } : undefined,
    };
    if (!f.programId && f.departmentId) where.academicProgram = { departmentId: f.departmentId };
    else if (!f.programId && f.facultyId) where.academicProgram = { department: { facultyId: f.facultyId } };

    const current = { semesterId, status: { not: 'WITHDRAWN' as const } };
    if (f.registered === 'yes') where.semesterEnrollments = { some: current };
    else {
      where.status = 'ACTIVE';
      if (f.registered === 'no') where.semesterEnrollments = { none: current };
    }
    if (f.search?.trim()) {
      const contains = { contains: f.search.trim(), mode: 'insensitive' as const };
      where.OR = [{ studentId: contains }, { user: { firstName: contains } }, { user: { lastName: contains } }];
    }
    return where;
  }

  private async semester(id: string) {
    const semester = await this.prisma.semester.findUnique({ where: { id: id ?? '' } });
    if (!semester) throw new NotFoundException('Semester not found');
    return semester;
  }
}
