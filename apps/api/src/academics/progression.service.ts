import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, ProgressionOutcome, ProgressionPolicy, ProgressionRunStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { SemesterRegistrationService } from './semester-registration.service';
import { CarryoverService } from './carryover.service';
import { bestAttempts, gpa, outstandingResults, publishedResults } from './results.util';

export interface RunScope {
  facultyId?: string;
  departmentId?: string;
  programId?: string;
  batchId?: string;
  sectionId?: string;
}

const LIMIT = 2000;
const person = { select: { firstName: true, lastName: true } } as const;

/**
 * Moving students on at the end of a semester: evaluate, review, submit,
 * approve, execute. Nothing changes for a student before execution.
 */
@Injectable()
export class ProgressionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly registrations: SemesterRegistrationService,
    private readonly carryover: CarryoverService,
  ) {}

  // ------------------------------------------------------------ rules

  private defaults() {
    return this.prisma.progressionPolicy.upsert({ where: { id: 'default' }, update: {}, create: { id: 'default' } });
  }

  async policies() {
    const fallback = await this.defaults();
    const overrides = await this.prisma.progressionPolicy.findMany({ where: { programId: { not: null } } });
    const programs = await this.prisma.program.findMany({
      where: { id: { in: overrides.map((o) => o.programId!) } },
      select: { id: true, name: true },
    });
    return {
      default: fallback,
      programs: overrides.map((o) => ({ ...o, programName: programs.find((p) => p.id === o.programId)?.name })),
    };
  }

  async savePolicy(
    programId: string | undefined,
    data: Omit<Prisma.ProgressionPolicyCreateInput, 'id' | 'programId'>,
    actorId: string,
  ) {
    const base = await this.defaults();
    const merged = { ...base, ...data };
    if (merged.promoteMaxFailed! > merged.conditionalMaxFailed!) {
      throw new BadRequestException('The limit for outright promotion cannot exceed the conditional limit');
    }
    let policy: ProgressionPolicy;
    if (programId) {
      if (!(await this.prisma.program.findUnique({ where: { id: programId } }))) {
        throw new NotFoundException('Program not found');
      }
      policy = await this.prisma.progressionPolicy.upsert({
        where: { programId },
        update: data,
        create: { ...data, programId },
      });
    } else {
      policy = await this.prisma.progressionPolicy.update({ where: { id: 'default' }, data });
    }
    await this.trace('policy', policy.id, actorId, data as Prisma.InputJsonObject);
    return policy;
  }

  async removePolicy(programId: string, actorId: string) {
    const { count } = await this.prisma.progressionPolicy.deleteMany({ where: { programId } });
    if (!count) throw new NotFoundException('This program uses the default rules');
    await this.trace('policy.remove', programId, actorId);
    return { removed: true };
  }

  // ------------------------------------------------------------ runs

  async runs() {
    const runs = await this.prisma.progressionRun.findMany({
      include: {
        fromSemester: { select: { name: true } },
        toSemester: { select: { name: true } },
        _count: { select: { entries: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return runs;
  }

  async detail(id: string) {
    const run = await this.prisma.progressionRun.findUnique({
      where: { id },
      include: {
        fromSemester: { select: { name: true } },
        toSemester: { select: { name: true } },
        entries: {
          include: { studentProfile: { select: { studentId: true, user: person } } },
          orderBy: { studentProfile: { studentId: 'asc' } },
        },
      },
    });
    if (!run) throw new NotFoundException('Progression run not found');
    const actors = await this.prisma.user.findMany({
      where: { id: { in: [run.createdBy, run.submittedBy, run.approvedBy, run.executedBy].filter(Boolean) as string[] } },
      select: { id: true, firstName: true, lastName: true },
    });
    const name = (userId: string | null) => {
      const u = actors.find((a) => a.id === userId);
      return u ? `${u.firstName} ${u.lastName}` : null;
    };
    return {
      ...run,
      createdByName: name(run.createdBy),
      approvedByName: name(run.approvedBy),
      entries: run.entries.map(({ studentProfile, ...e }) => ({
        ...e,
        studentId: studentProfile.studentId,
        name: `${studentProfile.user.firstName} ${studentProfile.user.lastName}`,
      })),
    };
  }

  async create(fromSemesterId: string, toSemesterId: string, scope: RunScope, actorId: string) {
    const [from, to] = await Promise.all([
      this.prisma.semester.findUnique({ where: { id: fromSemesterId } }),
      this.prisma.semester.findUnique({ where: { id: toSemesterId } }),
    ]);
    if (!from || !to) throw new NotFoundException('Semester not found');
    if (from.type !== 'REGULAR' || to.type !== 'REGULAR') {
      throw new BadRequestException('Progression runs between regular semesters');
    }
    if (to.startDate <= from.endDate) throw new BadRequestException(`${to.name} must start after ${from.name} ends`);
    if (to.status === 'COMPLETED' || to.status === 'CLOSED') {
      throw new BadRequestException(`${to.name} is ${to.status.toLowerCase()}`);
    }

    const student: Prisma.StudentProfileWhereInput = {
      status: 'ACTIVE',
      programId: scope.programId || undefined,
      batchId: scope.batchId || undefined,
      classMemberships: scope.sectionId ? { some: { sectionId: scope.sectionId } } : undefined,
    };
    if (!scope.programId && scope.departmentId) student.academicProgram = { departmentId: scope.departmentId };
    else if (!scope.programId && scope.facultyId) {
      student.academicProgram = { department: { facultyId: scope.facultyId } };
    }
    const where: Prisma.SemesterEnrollmentWhereInput = {
      semesterId: fromSemesterId,
      status: 'ENROLLED',
      progressions: { none: { active: true } },
      studentProfile: student,
    };
    const count = await this.prisma.semesterEnrollment.count({ where });
    if (!count) {
      throw new BadRequestException(`No registered students of ${from.name} are waiting for progression here`);
    }
    if (count > LIMIT) throw new BadRequestException(`${count} students match. Narrow the selection to ${LIMIT}`);

    const registrations = await this.prisma.semesterEnrollment.findMany({ where, select: { id: true } });
    const entries = await this.evaluate(registrations.map((r) => r.id));
    const run = await this.prisma.progressionRun.create({
      data: {
        fromSemesterId,
        toSemesterId,
        scope: await this.describe(scope),
        createdBy: actorId,
        entries: { create: entries },
      },
    });
    await this.trace('create', run.id, actorId, { students: entries.length });
    return run;
  }

  /** Re-reads results and rules for a draft run, discarding manual decisions. */
  async reevaluate(id: string, actorId: string) {
    const run = await this.expect(id, 'DRAFT');
    const current = await this.prisma.studentProgression.findMany({ where: { runId: run.id } });
    const fresh = await this.evaluate(current.map((e) => e.registrationId));
    await this.prisma.$transaction(
      fresh.map((entry) =>
        this.prisma.studentProgression.update({
          where: { runId_registrationId: { runId: id, registrationId: entry.registrationId } },
          data: { ...entry, overrideReason: null },
        }),
      ),
    );
    await this.trace('evaluate', id, actorId);
    return { evaluated: fresh.length };
  }

  async decide(id: string, entryId: string, decision: ProgressionOutcome, reason: string, actorId: string) {
    await this.expect(id, 'DRAFT');
    const entry = await this.entry(id, entryId);
    if (entry.recommendation === 'PENDING' && decision !== 'PENDING') {
      throw new BadRequestException('Results are not complete. Publish them, then evaluate again');
    }
    const updated = await this.prisma.studentProgression.update({
      where: { id: entryId },
      data: { decision, overrideReason: reason },
    });
    await this.trace('decide', id, actorId, { entryId, from: entry.decision, to: decision, reason });
    return updated;
  }

  async submit(id: string, actorId: string) {
    return this.move(id, 'DRAFT', { status: 'SUBMITTED', submittedBy: actorId, submittedAt: new Date() }, actorId);
  }

  async sendBack(id: string, actorId: string) {
    return this.move(id, 'SUBMITTED', { status: 'DRAFT', submittedBy: null, submittedAt: null }, actorId);
  }

  async approve(id: string, actorId: string) {
    const run = await this.expect(id, 'SUBMITTED');
    const policy = await this.defaults();
    if (policy.requireSeparateApprover && (run.createdBy === actorId || run.submittedBy === actorId)) {
      throw new BadRequestException('Someone other than the person who prepared this run must approve it');
    }
    return this.move(id, 'SUBMITTED', { status: 'APPROVED', approvedBy: actorId, approvedAt: new Date() }, actorId);
  }

  async cancel(id: string, actorId: string) {
    const { count } = await this.prisma.progressionRun.updateMany({
      where: { id, status: { in: ['DRAFT', 'SUBMITTED', 'APPROVED'] } },
      data: { status: 'CANCELLED' },
    });
    if (!count) throw new BadRequestException('Only a run that has not been executed can be cancelled');
    await this.prisma.studentProgression.updateMany({ where: { runId: id }, data: { active: false } });
    await this.trace('cancel', id, actorId);
    return { cancelled: true };
  }

  async execute(id: string, registerCourses: boolean, actorId: string) {
    // Claiming the run first means a second click cannot execute it twice.
    const { count } = await this.prisma.progressionRun.updateMany({
      where: { id, status: 'APPROVED' },
      data: { status: 'EXECUTING' },
    });
    if (!count) throw new BadRequestException('Only an approved run can be executed');
    const run = await this.prisma.progressionRun.findUniqueOrThrow({ where: { id } });
    const entries = await this.prisma.studentProgression.findMany({
      where: { runId: id, executedAt: null, active: true },
    });
    const summary = { moved: 0, completedProgram: 0, held: 0, errors: 0 };

    for (const entry of entries) {
      if (entry.decision === 'PENDING') {
        await this.prisma.studentProgression.update({
          where: { id: entry.id },
          data: { active: false, error: 'Held for review; evaluate again when results are complete' },
        });
        summary.held++;
        continue;
      }
      try {
        const next = await this.finish(entry.id, run.fromSemesterId);
        if (next === null) {
          summary.completedProgram++;
          continue;
        }
        const result = await this.registrations.register(
          run.toSemesterId,
          [entry.studentProfileId],
          { registerCourses },
          actorId,
        );
        if (result.failed.length) {
          await this.note(entry.id, `Not registered for the next semester: ${result.failed[0].reason}`);
          summary.errors++;
        } else {
          summary.moved++;
          if (registerCourses && entry.decision === 'REPEAT') {
            await this.retake(entry, run.toSemesterId, actorId);
          }
        }
      } catch (error) {
        // One student's problem must not stop the rest.
        const message = error instanceof BadRequestException ? error.message : 'Unexpected error';
        await this.prisma.studentProgression.update({
          where: { id: entry.id },
          data: { error: message, ...(await this.unfinished(entry.id)) },
        });
        summary.errors++;
      }
    }

    await this.prisma.progressionRun.update({
      where: { id },
      data: { status: 'EXECUTED', executedBy: actorId, executedAt: new Date() },
    });
    await this.trace('execute', id, actorId, summary);
    return summary;
  }

  /**
   * A repeating student has already taken the courses of that semester, so ordinary
   * registration adds nothing: the failed ones are registered again as carryovers.
   */
  private async retake(entry: { id: string; studentProfileId: string }, semesterId: string, actorId: string) {
    const { failed, refused } = await this.carryover.registerFailed(entry.studentProfileId, semesterId, actorId);
    if (!failed) await this.note(entry.id, 'Repeating with no failed course, so no courses were registered');
    else if (refused.length) await this.note(entry.id, `Courses not registered again. ${refused.join('; ')}`);
  }

  /** Changes an executed decision, with a reason, and renumbers the new registration. */
  async correct(id: string, entryId: string, decision: ProgressionOutcome, reason: string, actorId: string) {
    const run = await this.expect(id, 'EXECUTED');
    const entry = await this.entry(id, entryId);
    if (!entry.executedAt) throw new BadRequestException('This student was not moved by this run');
    if (decision === 'PENDING') throw new BadRequestException('A completed decision cannot become pending');
    await this.prisma.$transaction([
      this.prisma.studentProgression.update({
        where: { id: entryId },
        data: { decision, overrideReason: reason },
      }),
      this.prisma.semesterEnrollment.updateMany({
        where: { studentProfileId: entry.studentProfileId, semesterId: run.toSemesterId, status: 'ENROLLED' },
        data: { semesterNumber: entry.semesterNumber + (decision === 'REPEAT' ? 0 : 1) },
      }),
    ]);
    await this.trace('correct', id, actorId, { entryId, from: entry.decision, to: decision, reason });
    return { corrected: true };
  }

  // ------------------------------------------------------------ internals

  /** Closes the finished semester. Returns the next semester number, or null after the last one. */
  private async finish(entryId: string, fromSemesterId: string) {
    return this.prisma.$transaction(async (tx) => {
      const entry = await tx.studentProgression.findUniqueOrThrow({
        where: { id: entryId },
        include: { studentProfile: { include: { academicProgram: true } } },
      });
      const { count } = await tx.semesterEnrollment.updateMany({
        where: { id: entry.registrationId, status: 'ENROLLED' },
        data: { status: 'COMPLETED', termGpa: entry.semesterGpa, semesterNumber: entry.semesterNumber },
      });
      if (!count) throw new BadRequestException('The semester registration changed since evaluation');
      await tx.studentEnrollment.updateMany({
        where: { studentProfileId: entry.studentProfileId, semesterId: fromSemesterId, status: 'REGISTERED' },
        data: { status: 'COMPLETED' },
      });

      const program = entry.studentProfile.academicProgram;
      const next = entry.semesterNumber + (entry.decision === 'REPEAT' ? 0 : 1);
      const perYear = program ? Math.max(Math.ceil(program.totalSemesters / program.durationYears), 1) : 2;
      const finished = Boolean(program && next > program.totalSemesters);
      await tx.studentProfile.update({
        where: { id: entry.studentProfileId },
        data: { currentGpa: entry.cgpa, ...(!finished && { yearOfStudy: Math.ceil(next / perYear) }) },
      });
      await tx.studentProgression.update({ where: { id: entryId }, data: { executedAt: new Date(), error: null } });
      return finished ? null : next;
    });
  }

  /** A student whose semester was never closed stays available to a later run. */
  private async unfinished(entryId: string) {
    const entry = await this.prisma.studentProgression.findUniqueOrThrow({ where: { id: entryId } });
    return entry.executedAt ? {} : { active: false };
  }

  private note(id: string, error: string) {
    return this.prisma.studentProgression.update({ where: { id }, data: { error } });
  }

  private async evaluate(registrationIds: string[]) {
    const registrations = await this.prisma.semesterEnrollment.findMany({
      where: { id: { in: registrationIds } },
      include: {
        semester: true,
        studentProfile: { select: { programId: true } },
      },
    });
    const students = registrations.map((r) => r.studentProfileId);
    const [fallback, overrides, results, courses, history, equivalencies] = await Promise.all([
      this.defaults(),
      this.prisma.progressionPolicy.findMany({ where: { programId: { not: null } } }),
      publishedResults(this.prisma, students),
      this.prisma.studentEnrollment.findMany({
        where: { studentProfileId: { in: students }, status: { not: 'DROPPED' } },
        include: { course: { select: { code: true } } },
      }),
      this.prisma.semesterEnrollment.findMany({
        where: { studentProfileId: { in: students }, status: { not: 'WITHDRAWN' }, semester: { type: 'REGULAR' } },
        select: { studentProfileId: true, semesterNumber: true, semester: { select: { startDate: true } } },
      }),
      this.prisma.courseEquivalency.findMany(),
    ]);

    return registrations.map((registration) => {
      const id = registration.studentProfileId;
      const policy = overrides.find((o) => o.programId === registration.studentProfile.programId) ?? fallback;
      const own = results.filter((r) => r.studentProfileId === id);
      const term = own.filter((r) => r.semesterId === registration.semesterId);
      const taken = courses.filter((c) => c.studentProfileId === id && c.semesterId === registration.semesterId);
      const missing = taken.filter((c) => !term.some((r) => r.courseId === c.courseId)).map((c) => c.course.code);
      const failed = outstandingResults(own, equivalencies).map((r) => r.course.code);
      const semesterGpa = gpa(term);
      const cgpa = gpa(bestAttempts(own));
      const creditsEarned = term.reduce((n, r) => n + (r.passed ? r.credits : 0), 0);

      const notes: string[] = [];
      let outcome: ProgressionOutcome = 'PROMOTED';
      if (missing.length || !term.length) {
        outcome = 'PENDING';
        notes.push(missing.length ? `No published result for ${missing.join(', ')}` : 'No published results');
      } else if ((semesterGpa ?? 0) < policy.repeatBelowGpa) {
        outcome = 'REPEAT';
        notes.push(`Semester GPA below ${policy.repeatBelowGpa}`);
      } else if (failed.length > policy.conditionalMaxFailed) {
        outcome = 'REPEAT';
        notes.push(`${failed.length} courses outstanding, limit ${policy.conditionalMaxFailed}`);
      } else if (creditsEarned < policy.minSemesterCredits) {
        outcome = 'REPEAT';
        notes.push(`${creditsEarned} credits earned, ${policy.minSemesterCredits} required`);
      } else if ((cgpa ?? 0) < policy.minCgpa) {
        outcome = 'PROBATION';
        notes.push(`CGPA below ${policy.minCgpa}`);
      } else if (failed.length > policy.promoteMaxFailed) {
        outcome = 'CONDITIONAL';
        notes.push(`Carries ${failed.join(', ')}`);
      }

      const attended = history.filter(
        (h) => h.studentProfileId === id && h.semester.startDate <= registration.semester.startDate,
      ).length;
      return {
        studentProfileId: id,
        registrationId: registration.id,
        semesterNumber: registration.semesterNumber ?? Math.max(attended, 1),
        semesterGpa,
        cgpa,
        creditsEarned,
        failedCourses: failed,
        notes,
        recommendation: outcome,
        decision: outcome,
      };
    });
  }

  private async describe(scope: RunScope) {
    const find = async (model: 'faculty' | 'department' | 'program' | 'batch' | 'batchSection', id?: string) => {
      if (!id) return null;
      const delegate = this.prisma[model] as unknown as {
        findUnique(args: object): Promise<{ name: string } | null>;
      };
      return (await delegate.findUnique({ where: { id } }))?.name ?? null;
    };
    const parts = await Promise.all([
      find('faculty', scope.facultyId),
      find('department', scope.departmentId),
      find('program', scope.programId),
      find('batch', scope.batchId),
      find('batchSection', scope.sectionId),
    ]);
    return parts.filter(Boolean).join(' · ') || 'All students';
  }

  private async move(
    id: string,
    from: ProgressionRunStatus,
    data: Prisma.ProgressionRunUpdateManyMutationInput,
    actorId: string,
  ) {
    const { count } = await this.prisma.progressionRun.updateMany({ where: { id, status: from }, data });
    if (!count) await this.expect(id, from);
    await this.trace(String(data.status).toLowerCase(), id, actorId);
    return { status: data.status };
  }

  private async expect(id: string, status: ProgressionRunStatus) {
    const run = await this.prisma.progressionRun.findUnique({ where: { id } });
    if (!run) throw new NotFoundException('Progression run not found');
    if (run.status !== status) {
      throw new BadRequestException(`The run is ${run.status.toLowerCase()}, not ${status.toLowerCase()}`);
    }
    return run;
  }

  private async entry(runId: string, id: string) {
    const entry = await this.prisma.studentProgression.findUnique({ where: { id } });
    if (!entry || entry.runId !== runId) throw new NotFoundException('Student not found in this run');
    return entry;
  }

  private async trace(action: string, entityId: string, userId: string, meta?: Prisma.InputJsonObject) {
    await this.audit.record({
      userId,
      action: `academic.progression.${action}`,
      entityType: 'ProgressionRun',
      entityId,
      meta,
    });
  }
}
