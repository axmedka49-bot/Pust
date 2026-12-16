import { ExamType, GradeStatus, Prisma, PrismaClient } from '@prisma/client';
import { gradeBands, gradeFor } from '../academics/results.util';

type Db = PrismaClient | Prisma.TransactionClient;

/** The three parts every installation starts with. They can be renamed and reweighted. */
export const SYSTEM_COMPONENTS: { key: string; type: ExamType; label: string; weight: number; sortOrder: number }[] = [
  { key: 'assessment', type: 'CONTINUOUS_ASSESSMENT', label: 'Assessments', weight: 30, sortOrder: 1 },
  { key: 'midterm', type: 'MIDTERM', label: 'Mid-term', weight: 20, sortOrder: 2 },
  { key: 'final', type: 'FINAL', label: 'Final exam', weight: 50, sortOrder: 3 },
];

/** Assessments are totalled from items, and a supplementary exam replaces the final: neither can go. */
export const REQUIRED_KEYS = ['assessment', 'final'];

const round = (n: number) => Math.round(n * 100) / 100;

export type Component = {
  key: string;
  type: ExamType;
  label: string;
  weight: number;
  templateId: string;
  system: boolean;
  active: boolean;
  sortOrder: number;
};

/** The parts a subject is marked in, in order. Inactive ones are left out unless asked for. */
export async function components(db: Db, options: { all?: boolean } = {}): Promise<Component[]> {
  let rows = await db.examTemplate.findMany({ orderBy: [{ sortOrder: 'asc' }, { label: 'asc' }] });
  const missing = SYSTEM_COMPONENTS.filter((c) => !rows.some((r) => r.key === c.key));
  for (const c of missing) {
    await db.examTemplate.create({
      data: { key: c.key, type: c.type, label: c.label, weightPct: c.weight, maxMarks: c.weight, sortOrder: c.sortOrder, system: true },
    });
  }
  if (missing.length) rows = await db.examTemplate.findMany({ orderBy: [{ sortOrder: 'asc' }, { label: 'asc' }] });
  return rows
    .filter((r) => options.all || r.active)
    .map((r) => ({
      key: r.key,
      type: r.type,
      label: r.label,
      weight: r.weightPct ?? 0,
      templateId: r.id,
      system: r.system,
      active: r.active,
      sortOrder: r.sortOrder,
    }));
}

/**
 * The record holding one part's marks for a subject in a semester, by template id. Older data
 * can have several; the one with the most marks is the one in use.
 */
export async function componentExams(db: Db, courseId: string, semesterId: string) {
  const [exams, systems] = await Promise.all([
    db.exam.findMany({ where: { courseId, semesterId }, include: { marks: true }, orderBy: { createdAt: 'asc' } }),
    db.examTemplate.findMany({ where: { system: true }, select: { id: true, type: true } }),
  ]);
  const byType = new Map(systems.map((t) => [t.type, t.id]));
  const chosen = new Map<string, (typeof exams)[number]>();
  for (const exam of exams) {
    const id = exam.templateId ?? byType.get(exam.type);
    if (!id) continue;
    const current = chosen.get(id);
    if (!current || exam.marks.length > current.marks.length) chosen.set(id, exam);
  }
  return chosen;
}

/** A result's parts by key: the stored map, with the three fixed columns for older results. */
export function storedParts(grade: {
  continuousScore: number;
  midtermScore: number;
  finalScore: number;
  partScores: Prisma.JsonValue;
}): Record<string, number> {
  const parts = (grade.partScores ?? {}) as Record<string, number>;
  return {
    assessment: grade.continuousScore,
    midterm: grade.midtermScore,
    final: grade.finalScore,
    ...parts,
  };
}

/** The columns kept for the three original parts, so reports and dashboards keep working. */
export function legacyColumns(parts: Record<string, number>) {
  return {
    continuousScore: Math.round(parts.assessment ?? 0),
    midtermScore: Math.round(parts.midterm ?? 0),
    finalScore: Math.round(parts.final ?? 0),
  };
}

export async function ensureExam(
  db: Db,
  courseId: string,
  semesterId: string,
  component: Awaited<ReturnType<typeof components>>[number],
  actorId?: string,
) {
  const found = (await componentExams(db, courseId, semesterId)).get(component.templateId);
  if (found) return found;
  const course = await db.course.findUniqueOrThrow({ where: { id: courseId } });
  return db.exam.create({
    data: {
      title: `${course.code} ${component.label}`,
      type: component.type,
      courseId,
      semesterId,
      maxMarks: Math.max(Math.round(component.weight), 1),
      weightPct: component.weight,
      templateId: component.templateId,
      createdBy: actorId,
    },
    include: { marks: true },
  });
}

/** A stored score expressed out of the part's weight. */
export const outOf = (score: number, maxMarks: number, weight: number) => round((score / maxMarks) * weight);

/**
 * Rebuilds the draft result of each student from the parts in use. A result exists
 * only when every part is in, so an unfinished one can never be published.
 */
export async function recompute(db: Db, courseId: string, semesterId: string, studentIds: string[]) {
  const [parts, exams, bands, semester] = await Promise.all([
    components(db),
    componentExams(db, courseId, semesterId),
    gradeBands(db),
    db.semester.findUniqueOrThrow({ where: { id: semesterId } }),
  ]);
  for (const studentProfileId of studentIds) {
    const existing = await db.assessmentGrade.findFirst({ where: { studentProfileId, courseId, semesterId } });
    if (existing && existing.status !== GradeStatus.DRAFT) continue;

    const scores: Record<string, number> = {};
    let complete = true;
    for (const part of parts) {
      const exam = exams.get(part.templateId);
      const mark = exam?.marks.find((m) => m.studentProfileId === studentProfileId);
      if (!mark) {
        complete = false;
        break;
      }
      scores[part.key] = outOf(mark.score, exam!.maxMarks, part.weight);
    }
    if (!complete) {
      if (existing) await db.assessmentGrade.delete({ where: { id: existing.id } });
      continue;
    }
    const total = Math.round(Object.values(scores).reduce((n, v) => n + v, 0));
    const { grade, points } = gradeFor(bands, total);
    const data = {
      ...legacyColumns(scores),
      partScores: scores as Prisma.InputJsonObject,
      total,
      grade,
      points,
    };
    if (existing) await db.assessmentGrade.update({ where: { id: existing.id }, data });
    else {
      await db.assessmentGrade.create({
        data: { studentProfileId, courseId, semesterId, semesterName: semester.name, ...data },
      });
    }
  }
}
