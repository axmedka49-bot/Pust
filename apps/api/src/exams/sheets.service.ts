import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { GradeStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { changeItem, listItems, saveItemScores } from './assessment-items';
import { componentExams, components, ensureExam, outOf, recompute, storedParts } from './mark-components';
import { SaveSheetDto, SheetMarkDto } from './dto/sheets.dto';
import { studentsOf } from '../authorization/access-control.service';

export type SheetAction = 'submit' | 'approve' | 'publish' | 'return';

const STEPS: Record<SheetAction, { from: GradeStatus[]; to: GradeStatus }> = {
  submit: { from: ['DRAFT'], to: 'PENDING_APPROVAL' },
  approve: { from: ['PENDING_APPROVAL'], to: 'APPROVED' },
  publish: { from: ['APPROVED'], to: 'PUBLISHED' },
  return: { from: ['PENDING_APPROVAL', 'APPROVED'], to: 'DRAFT' },
};

const STUDIED = ['REGISTERED' as const, 'COMPLETED' as const];

/** One subject in one semester: every student's three marks and the result. */
@Injectable()
export class SheetsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** The subjects taken in a semester, with how far each one has got. */
  async subjects(semesterId: string, departments: string[] | null = null) {
    const studentProfile = studentsOf(departments);
    const [registrations, grades] = await Promise.all([
      this.prisma.studentEnrollment.findMany({
        where: { semesterId, status: { in: STUDIED }, studentProfile },
        select: { courseId: true, studentProfileId: true },
      }),
      this.prisma.assessmentGrade.findMany({
        where: { semesterId, studentProfile },
        select: {
          courseId: true,
          studentProfileId: true,
          status: true,
          _count: { select: { versions: { where: { status: 'PENDING' } } } },
        },
      }),
    ]);
    const courses = await this.prisma.course.findMany({
      where: { id: { in: [...registrations, ...grades].map((r) => r.courseId) } },
      select: { id: true, code: true, title: true },
      orderBy: { code: 'asc' },
    });
    return courses.map((course) => {
      const results = grades.filter((g) => g.courseId === course.id);
      const students = new Set(
        [...registrations, ...grades].filter((r) => r.courseId === course.id).map((r) => r.studentProfileId),
      );
      const count = (status: GradeStatus) => results.filter((g) => g.status === status).length;
      return {
        ...course,
        students: students.size,
        incomplete: students.size - results.length,
        draft: count('DRAFT'),
        submitted: count('PENDING_APPROVAL'),
        approved: count('APPROVED'),
        published: count('PUBLISHED'),
        changes: results.reduce((n, g) => n + g._count.versions, 0),
      };
    });
  }

  async sheet(courseId: string, semesterId: string, departments: string[] | null = null) {
    const studentProfile = studentsOf(departments);
    const [course, semester] = await Promise.all([
      this.prisma.course.findUnique({ where: { id: courseId }, select: { id: true, code: true, title: true } }),
      this.prisma.semester.findUnique({ where: { id: semesterId }, select: { id: true, name: true } }),
    ]);
    if (!course || !semester) throw new NotFoundException('Subject or semester not found');
    const [parts, exams, students, grades, versions, notPassed, items] = await Promise.all([
      components(this.prisma),
      componentExams(this.prisma, courseId, semesterId),
      this.roster(courseId, semesterId, departments),
      this.prisma.assessmentGrade.findMany({ where: { courseId, semesterId, studentProfile } }),
      this.prisma.resultVersion.findMany({
        where: { grade: { courseId, semesterId, studentProfile } },
        orderBy: { createdAt: 'desc' },
      }),
      this.notPassed(courseId),
      listItems(this.prisma, courseId, semesterId),
    ]);
    const users = await this.prisma.user.findMany({
      where: { id: { in: versions.flatMap((v) => [v.requestedBy, v.decidedBy ?? v.requestedBy]) } },
      select: { id: true, firstName: true, lastName: true },
    });
    const userName = (id: string | null) => {
      const user = users.find((u) => u.id === id);
      return user ? `${user.firstName} ${user.lastName}` : null;
    };
    return {
      course,
      semester,
      components: parts.map((p) => ({
        key: p.key,
        label: p.label,
        max: p.weight,
        date: exams.get(p.templateId)?.date?.toISOString().slice(0, 10) ?? null,
      })),
      items: items.map((i) => ({ id: i.id, name: i.name, maxMarks: i.maxMarks })),
      rows: students.map((s) => {
        const grade = grades.find((g) => g.studentProfileId === s.id);
        // A submitted result shows the marks it holds, even if the parts have changed since.
        const held = grade && grade.status !== 'DRAFT' ? storedParts(grade) : null;
        const scores = Object.fromEntries(
          parts.map((p) => {
            if (held) return [p.key, held[p.key] ?? null];
            const exam = exams.get(p.templateId);
            const mark = exam?.marks.find((m) => m.studentProfileId === s.id);
            return [p.key, mark ? outOf(mark.score, exam!.maxMarks, p.weight) : null];
          }),
        );
        return {
          studentProfileId: s.id,
          studentId: s.studentId,
          name: `${s.user.firstName} ${s.user.lastName}`,
          scores,
          itemScores: Object.fromEntries(
            items.map((i) => [i.id, i.scores.find((x) => x.studentProfileId === s.id)?.score ?? null]),
          ),
          total: grade?.total ?? null,
          grade: grade?.grade ?? null,
          status: grade?.status ?? null,
          locked: Boolean(grade && grade.status !== 'DRAFT'),
          resultId: grade?.id ?? null,
          pendingChange: versions.some((v) => v.gradeId === grade?.id && v.status === 'PENDING'),
          supplementary: versions.some(
            (v) => v.gradeId === grade?.id && v.kind === 'SUPPLEMENTARY' && v.status === 'APPLIED',
          ),
          failed: grade?.status === 'PUBLISHED' && grade.points <= 0 && notPassed.has(s.id),
        };
      }),
      changes: versions.map((v) => {
        const owner = grades.find((g) => g.id === v.gradeId)?.studentProfileId;
        const student = students.find((s) => s.id === owner);
        return {
          id: v.id,
          student: student ? `${student.user.firstName} ${student.user.lastName}` : '',
          kind: v.kind,
          status: v.status,
          reason: v.reason,
          examDate: v.examDate?.toISOString().slice(0, 10) ?? null,
          previous: v.previous,
          proposed: v.proposed,
          requestedBy: userName(v.requestedBy),
          decidedBy: userName(v.decidedBy),
        };
      }),
    };
  }

  async save(courseId: string, dto: SaveSheetDto, actorId: string) {
    const { semesterId } = dto;
    const roster = new Set((await this.roster(courseId, semesterId)).map((s) => s.id));
    if (dto.marks.some((m) => !roster.has(m.studentProfileId))) {
      throw new BadRequestException('A student is not registered for this subject in this semester');
    }
    await this.prisma.$transaction(
      async (tx) => {
        const parts = await components(tx);
        const ids = dto.marks.map((m) => m.studentProfileId);
        const locked = await tx.assessmentGrade.count({
          where: { courseId, semesterId, studentProfileId: { in: ids }, status: { not: 'DRAFT' } },
        });
        if (locked) throw new BadRequestException('Marks cannot change once a result is submitted. Return it first');

        const itemised = await tx.assessmentItem.count({ where: { courseId, semesterId } });
        const known = new Set(parts.map((p) => p.key));
        for (const m of dto.marks) {
          const unknown = Object.keys(m.scores ?? {}).find((k) => !known.has(k));
          if (unknown) throw new BadRequestException(`"${unknown}" is not an assessment type in use`);
          for (const [k, v] of Object.entries(m.scores ?? {})) {
            if (v !== null && (typeof v !== 'number' || !Number.isFinite(v) || v < 0)) {
              throw new BadRequestException(`The mark for ${k} must be a number from 0, or empty`);
            }
          }
        }
        if (itemised && dto.marks.some((m) => markOf(m, 'assessment') !== undefined)) {
          throw new BadRequestException('The assessment mark is totalled from its items');
        }

        for (const part of parts) {
          const sent = dto.marks.filter((m) => markOf(m, part.key) !== undefined);
          const date = dateOf(dto, part.key);
          if (!sent.length && date === undefined) continue;
          const over = sent.find((m) => (markOf(m, part.key) ?? 0) > part.weight);
          if (over) throw new BadRequestException(`${part.label} is marked out of ${part.weight}`);

          const exam = await ensureExam(tx, courseId, semesterId, part, actorId);
          for (const mark of sent) {
            const value = markOf(mark, part.key);
            const key = { examId: exam.id, studentProfileId: mark.studentProfileId };
            if (value === null) {
              await tx.examMark.deleteMany({ where: key });
              continue;
            }
            // Older records may be marked out of 100; keep their own scale.
            const score = (value! / part.weight) * exam.maxMarks;
            await tx.examMark.upsert({
              where: { examId_studentProfileId: key },
              update: { score, enteredBy: actorId },
              create: { ...key, score, enteredBy: actorId },
            });
          }
          await tx.exam.update({
            where: { id: exam.id },
            data: {
              weightPct: part.weight,
              ...(date !== undefined && { date: date ? new Date(date) : null }),
              // Students see the final mark only once results are published.
              ...(sent.length && { status: 'COMPLETED', ...(part.key !== 'final' && { released: true }) }),
            },
          });
        }
        const points = dto.marks.flatMap((m) =>
          (m.items ?? []).map((i) => ({ itemId: i.itemId, score: i.score, studentProfileId: m.studentProfileId })),
        );
        if (points.length) await saveItemScores(tx, courseId, semesterId, points, actorId);
        await recompute(tx, courseId, semesterId, ids);
      },
      { timeout: 30_000 },
    );
    await this.trace('save-marks', courseId, actorId, { semesterId, students: dto.marks.length });
    return this.sheet(courseId, semesterId);
  }

  async changeItem(
    courseId: string,
    semesterId: string,
    itemId: string | null,
    input: { name: string; maxMarks: number } | null,
    actorId: string,
  ) {
    await this.prisma.$transaction((tx) => changeItem(tx, courseId, semesterId, itemId, input, actorId), {
      timeout: 30_000,
    });
    await this.trace('items', courseId, actorId, { semesterId, name: input?.name ?? null, maxMarks: input?.maxMarks ?? null });
    return this.sheet(courseId, semesterId);
  }

  /** Moves a subject's results one step; only this subject and semester are touched. */
  async advance(
    courseId: string,
    semesterId: string,
    action: SheetAction,
    actorId: string,
    departments: string[] | null = null,
  ) {
    const step = STEPS[action];
    if (!step) throw new BadRequestException('Unknown action');
    const now = new Date();
    const { count } = await this.prisma.assessmentGrade.updateMany({
      where: { courseId, semesterId, status: { in: step.from }, studentProfile: studentsOf(departments) },
      data: {
        status: step.to,
        ...(action === 'approve' && { approvedBy: actorId, approvedAt: now }),
        ...(action === 'publish' && { publishedBy: actorId, publishedAt: now }),
      },
    });
    if (!count) throw new BadRequestException('There are no results ready for this step');
    if (action === 'publish') {
      await this.prisma.exam.updateMany({
        where: { courseId, semesterId },
        data: { released: true, releasedAt: now, releasedBy: actorId },
      });
    }
    await this.trace(action, courseId, actorId, { semesterId, count });
    return { updated: count };
  }

  /** Students who have not passed this subject in any attempt. */
  private async notPassed(courseId: string) {
    const results = await this.prisma.assessmentGrade.findMany({
      where: { courseId, status: 'PUBLISHED' },
      select: { studentProfileId: true, points: true },
    });
    const passed = new Set(results.filter((r) => r.points > 0).map((r) => r.studentProfileId));
    return new Set(results.filter((r) => !passed.has(r.studentProfileId)).map((r) => r.studentProfileId));
  }

  /** Students registered for the subject that semester, plus anyone holding a result for it. */
  private async roster(courseId: string, semesterId: string, departments: string[] | null = null) {
    return this.prisma.studentProfile.findMany({
      where: {
        ...studentsOf(departments),
        OR: [
          { enrollments: { some: { courseId, semesterId, status: { in: STUDIED } } } },
          { grades: { some: { courseId, semesterId } } },
        ],
      },
      select: { id: true, studentId: true, user: { select: { firstName: true, lastName: true } } },
      orderBy: { studentId: 'asc' },
    });
  }

  private async trace(action: string, entityId: string, userId: string, meta: Record<string, string | number | null>) {
    await this.audit.record({ userId, action: `exams.sheet.${action}`, entityType: 'MarkSheet', entityId, meta });
  }
}

const LEGACY_PARTS = ['assessment', 'midterm', 'final'] as const;

/** A student's mark for a part: undefined when not sent, null when cleared. */
function markOf(mark: SheetMarkDto, key: string): number | null | undefined {
  if (mark.scores && key in mark.scores) return mark.scores[key];
  return (LEGACY_PARTS as readonly string[]).includes(key) ? mark[key as (typeof LEGACY_PARTS)[number]] : undefined;
}

/** The exam date sent for a part: undefined when not sent, '' when cleared. */
function dateOf(dto: SaveSheetDto, key: string): string | undefined {
  if (dto.dates && key in dto.dates) return dto.dates[key];
  return key === 'midterm' ? dto.midtermDate : key === 'final' ? dto.finalDate : undefined;
}
