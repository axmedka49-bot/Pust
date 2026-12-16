import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, ResultChangeKind } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { gradeBands, gradeFor } from '../academics/results.util';
import { componentExams, components, ensureExam, legacyColumns, outOf, storedParts } from './mark-components';
import { ResultChangeDto } from './dto/sheets.dto';
import { studentsOf } from '../authorization/access-control.service';

export type ChangeDecision = 'approve' | 'reject';

/** The values of a result, as stored before and after a change. */
export interface ResultValues {
  assessment: number;
  midterm: number;
  final: number;
  /** Every part by key. Changes made before assessment types were configurable do not have it. */
  parts?: Record<string, number>;
  total: number;
  grade: string | null;
  points: number;
}

/**
 * Changes to published results: corrections and supplementary exams. Nothing
 * moves until a request is approved, and every request is kept.
 */
@Injectable()
export class ResultChangesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async request(courseId: string, dto: ResultChangeDto, actorId: string) {
    const version = await this.prisma.$transaction(async (tx) => {
      // Requests for one result queue here, so two cannot be pending at once.
      await tx.$queryRaw`SELECT id FROM assessment_grades WHERE id = ${dto.resultId} FOR UPDATE`;
      const result = await tx.assessmentGrade.findUnique({
        where: { id: dto.resultId },
        include: { versions: true },
      });
      if (!result || result.courseId !== courseId || !result.semesterId) {
        throw new NotFoundException('Result not found');
      }
      if (result.status !== 'PUBLISHED') {
        throw new BadRequestException('Only published results are changed this way. Return the sheet to draft instead');
      }
      if (result.versions.some((v) => v.status === 'PENDING')) {
        throw new BadRequestException('A change to this result is already waiting for approval');
      }

      const [parts, exams, bands] = await Promise.all([
        components(tx),
        componentExams(tx, courseId, result.semesterId),
        gradeBands(tx),
      ]);
      const stored = storedParts(result);
      const marked = parts.map((part) => {
        const exam = exams.get(part.templateId);
        const mark = exam?.marks.find((m) => m.studentProfileId === result.studentProfileId);
        return mark ? outOf(mark.score, exam!.maxMarks, part.weight) : null;
      });
      const sentFor = (key: string): number | undefined =>
        dto.scores?.[key] ?? (key === 'assessment' || key === 'midterm' || key === 'final' ? dto[key] : undefined);

      const supplementary = dto.kind === ResultChangeKind.SUPPLEMENTARY;
      if (supplementary) {
        await this.assertSupplementary(tx, result);
        if (sentFor('final') === undefined) throw new BadRequestException('Enter the supplementary exam mark');
        // Migrated results can hold a total without the parts it came from.
        if (marked.every((m) => m === null) && !stored.assessment && !stored.midterm && result.total) {
          throw new BadRequestException('This result has no part marks recorded. Correct it first');
        }
      }

      const values: Record<string, number> = {};
      parts.forEach((part, i) => {
        const sent = supplementary && part.key !== 'final' ? undefined : sentFor(part.key);
        const value = sent ?? marked[i] ?? stored[part.key] ?? 0;
        if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
          throw new BadRequestException(`${part.label} must be a number from 0`);
        }
        if (value > part.weight) throw new BadRequestException(`${part.label} is marked out of ${part.weight}`);
        values[part.key] = value;
      });
      let total = Math.round(Object.values(values).reduce((n, v) => n + v, 0));
      if (supplementary) {
        const policy = await tx.registrationPolicy.findUnique({ where: { id: 'default' } });
        if (policy?.supplementaryMaxScore != null) total = Math.min(total, policy.supplementaryMaxScore);
      }

      const previous: ResultValues = {
        assessment: stored.assessment,
        midterm: stored.midterm,
        final: stored.final,
        parts: stored,
        total: result.total,
        grade: result.grade,
        points: result.points,
      };
      const proposed: ResultValues = {
        assessment: values.assessment ?? 0,
        midterm: values.midterm ?? 0,
        final: values.final ?? 0,
        parts: values,
        total,
        ...gradeFor(bands, total),
      };
      return tx.resultVersion.create({
        data: {
          gradeId: result.id,
          version: result.versions.length + 1,
          kind: dto.kind,
          reason: dto.reason.trim(),
          examDate: supplementary && dto.examDate ? new Date(dto.examDate) : null,
          previous: previous as unknown as Prisma.InputJsonObject,
          proposed: proposed as unknown as Prisma.InputJsonObject,
          requestedBy: actorId,
        },
      });
    });
    await this.trace('request', version.id, actorId, { kind: version.kind, resultId: dto.resultId });
    return version;
  }

  async decide(id: string, decision: ChangeDecision, actorId: string, departments: string[] | null = null) {
    // A change for a student outside the user's area is reported as not there.
    const inArea = await this.prisma.resultVersion.count({
      where: { id, grade: { studentProfile: studentsOf(departments) } },
    });
    if (!inArea) throw new NotFoundException('Change not found');
    if (decision !== 'approve' && decision !== 'reject') throw new BadRequestException('Unknown decision');
    const outcome = await this.prisma.$transaction(async (tx) => {
      const status = decision === 'approve' ? 'APPLIED' : 'REJECTED';
      const { count } = await tx.resultVersion.updateMany({
        where: { id, status: 'PENDING' },
        data: { status, decidedBy: actorId, decidedAt: new Date() },
      });
      if (!count) throw new BadRequestException('This request has already been decided');
      if (decision === 'reject') return { status, changed: false };

      const version = await tx.resultVersion.findUniqueOrThrow({ where: { id }, include: { grade: true } });
      const previous = version.previous as unknown as ResultValues;
      const proposed = version.proposed as unknown as ResultValues;
      // A supplementary sitting never leaves a student worse off.
      if (version.kind === 'SUPPLEMENTARY' && proposed.total <= previous.total) return { status, changed: false };

      const { gradeId, grade } = version;
      const parts = proposed.parts ?? { assessment: proposed.assessment, midterm: proposed.midterm, final: proposed.final };
      await tx.assessmentGrade.update({
        where: { id: gradeId },
        data: {
          ...legacyColumns(parts),
          partScores: parts as Prisma.InputJsonObject,
          total: proposed.total,
          grade: proposed.grade,
          points: proposed.points,
        },
      });
      // Keep the mark sheet in step with the result.
      for (const part of await components(tx)) {
        if (version.kind === 'SUPPLEMENTARY' && part.key !== 'final') continue;
        if (parts[part.key] === undefined) continue;
        const exam = await ensureExam(tx, grade.courseId, grade.semesterId!, part, actorId);
        const key = { examId: exam.id, studentProfileId: grade.studentProfileId };
        const score = (parts[part.key] / part.weight) * exam.maxMarks;
        await tx.examMark.upsert({
          where: { examId_studentProfileId: key },
          update: { score, enteredBy: actorId },
          create: { ...key, score, enteredBy: actorId },
        });
      }
      return { status, changed: true };
    });
    await this.trace(decision, id, actorId);
    return outcome;
  }

  /** A supplementary exam is one more chance at a failed attempt, before it is retaken. */
  private async assertSupplementary(
    tx: Prisma.TransactionClient,
    result: { studentProfileId: string; courseId: string; points: number; versions: { kind: string; status: string }[] },
  ) {
    const { studentProfileId, courseId } = result;
    if (result.points > 0) throw new BadRequestException('Only a failed result can have a supplementary exam');
    if (result.versions.some((v) => v.kind === 'SUPPLEMENTARY' && v.status === 'APPLIED')) {
      throw new BadRequestException('The supplementary exam for this attempt has already been taken');
    }
    const passed = await tx.assessmentGrade.count({
      where: { studentProfileId, courseId, status: 'PUBLISHED', points: { gt: 0 } },
    });
    if (passed) throw new BadRequestException('The student has since passed this course');
    const retaking = await tx.studentEnrollment.count({
      where: {
        studentProfileId,
        status: 'REGISTERED',
        attemptType: { not: 'REGULAR' },
        OR: [{ courseId }, { replacesCourseId: courseId }],
      },
    });
    if (retaking) throw new BadRequestException('The student is registered to retake this course. Cancel that first');
  }

  private async trace(action: string, entityId: string, userId: string, meta?: Prisma.InputJsonObject) {
    await this.audit.record({ userId, action: `exams.result-change.${action}`, entityType: 'ResultVersion', entityId, meta });
  }
}
