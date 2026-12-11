import { GradeStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

/** Published assessment grades are the only record of results. */
export async function publishedResults(prisma: PrismaService, studentProfileIds: string[]) {
  const rows = await prisma.assessmentGrade.findMany({
    where: { studentProfileId: { in: studentProfileIds }, status: GradeStatus.PUBLISHED },
    include: { course: { select: { id: true, code: true, title: true, credits: true } } },
    orderBy: [{ course: { code: 'asc' } }, { createdAt: 'asc' }],
  });
  return rows.map((r) => ({
    id: r.id,
    studentProfileId: r.studentProfileId,
    courseId: r.courseId,
    semesterId: r.semesterId,
    semester: r.semesterName,
    score: r.total,
    grade: r.grade,
    points: r.points,
    credits: r.course.credits,
    course: r.course,
    passed: r.points > 0,
  }));
}

export type Result = Awaited<ReturnType<typeof publishedResults>>[number];

export const round2 = (n: number) => Math.round(n * 100) / 100;

/** Credit-weighted grade point average; null when nothing carries credit. */
export function gpa(results: Result[]) {
  const credits = results.reduce((n, r) => n + r.credits, 0);
  return credits ? round2(results.reduce((n, r) => n + r.points * r.credits, 0) / credits) : null;
}

/** The best attempt at each course. A retake never erases the earlier row, it only outranks it. */
export function bestAttempts(results: Result[]) {
  const best = new Map<string, Result>();
  for (const r of results) {
    const current = best.get(r.courseId);
    if (!current || r.points > current.points) best.set(r.courseId, r);
  }
  return [...best.values()];
}

export const earnedCredits = (results: Result[]) =>
  bestAttempts(results).reduce((n, r) => n + (r.passed ? r.credits : 0), 0);

export const passedCourseIds = (results: Result[]) =>
  new Set(results.filter((r) => r.passed).map((r) => r.courseId));

export type Equivalence = { courseId: string; equivalentId: string };

/** The courses that count as passed, including their equivalents. */
export function creditedCourseIds(results: Result[], equivalencies: Equivalence[]) {
  const passed = passedCourseIds(results);
  const credited = new Set(passed);
  for (const e of equivalencies) {
    if (passed.has(e.courseId)) credited.add(e.equivalentId);
    if (passed.has(e.equivalentId)) credited.add(e.courseId);
  }
  return credited;
}

/** Courses failed and not since passed, in the course itself or an equivalent. */
export function outstandingResults(results: Result[], equivalencies: Equivalence[]) {
  const credited = creditedCourseIds(results, equivalencies);
  return bestAttempts(results).filter((r) => !r.passed && !credited.has(r.courseId));
}

export async function gradeBands(prisma: Pick<PrismaService, 'gradeBand'>) {
  return prisma.gradeBand.findMany({ orderBy: { minScore: 'desc' } });
}

export function gradeFor(bands: { letter: string; minScore: number; points: number }[], score: number) {
  const band = bands.find((b) => score >= b.minScore) ?? bands[bands.length - 1];
  return { grade: band.letter, points: band.points };
}
