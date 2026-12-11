import { ExamType, GradeStatus, Prisma, PrismaClient } from '@prisma/client';
import { gradeBands, gradeFor } from '../academics/results.util';

type Db = PrismaClient | Prisma.TransactionClient;

export type ComponentKey = 'assessment' | 'midterm' | 'final';

/** Every subject is marked in these three parts. The weights can be changed, the parts cannot. */
export const COMPONENTS: { key: ComponentKey; type: ExamType; label: string; weight: number }[] = [
  { key: 'assessment', type: 'CONTINUOUS_ASSESSMENT', label: 'Assessments', weight: 30 },
  { key: 'midterm', type: 'MIDTERM', label: 'Mid-term', weight: 20 },
  { key: 'final', type: 'FINAL', label: 'Final exam', weight: 50 },
];

const round = (n: number) => Math.round(n * 100) / 100;

export async function components(db: Db) {
  const rows = await db.examTemplate.findMany({ where: { type: { in: COMPONENTS.map((c) => c.type) } } });
  return Promise.all(
    COMPONENTS.map(async (c) => {
      const template =
        rows.find((r) => r.type === c.type) ??
        (await db.examTemplate.create({
          data: { type: c.type, label: c.label, weightPct: c.weight, maxMarks: c.weight },
        }));
      return { ...c, weight: template.weightPct ?? c.weight, templateId: template.id };
    }),
  );
}

/**
 * The record holding one part's marks for a subject in a semester. Older data can
 * have several; the one with the most marks is the one in use.
 */
export async function componentExams(db: Db, courseId: string, semesterId: string) {
  const exams = await db.exam.findMany({
    where: { courseId, semesterId, type: { in: COMPONENTS.map((c) => c.type) } },
    include: { marks: true },
    orderBy: { createdAt: 'asc' },
  });
  const chosen = new Map<ExamType, (typeof exams)[number]>();
  for (const exam of exams) {
    const current = chosen.get(exam.type);
    if (!current || exam.marks.length > current.marks.length) chosen.set(exam.type, exam);
  }
  return chosen;
}

export async function ensureExam(
  db: Db,
  courseId: string,
  semesterId: string,
  component: Awaited<ReturnType<typeof components>>[number],
  actorId?: string,
) {
  const found = (await componentExams(db, courseId, semesterId)).get(component.type);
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
 * Rebuilds the draft result of each student from the three parts. A result exists
 * only when all three are in, so an unfinished one can never be published.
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

    const scores = parts.map((part) => {
      const exam = exams.get(part.type);
      const mark = exam?.marks.find((m) => m.studentProfileId === studentProfileId);
      return mark ? outOf(mark.score, exam!.maxMarks, part.weight) : null;
    });
    if (scores.some((s) => s === null)) {
      if (existing) await db.assessmentGrade.delete({ where: { id: existing.id } });
      continue;
    }
    const [continuous, midterm, final] = scores as number[];
    const total = Math.round(continuous + midterm + final);
    const { grade, points } = gradeFor(bands, total);
    const data = {
      continuousScore: Math.round(continuous),
      midtermScore: Math.round(midterm),
      finalScore: Math.round(final),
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
