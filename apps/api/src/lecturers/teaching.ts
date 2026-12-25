import { Prisma, PrismaClient } from '@prisma/client';

/** What a lecturer teaches of one course in one semester. */
export interface Teaching {
  courseId: string;
  /** Null for a timetable entry that belongs to no semester. */
  semesterId: string | null;
  /** The classes they teach; null means everyone taking the course. */
  sectionIds: string[] | null;
}

/**
 * Courses and classes of a lecturer, from course assignments and timetable entries.
 * An assignment without a class covers the whole course. Otherwise the lecturer is limited
 * to the classes named by their assignments or timetable entries, when there are any.
 */
export async function teachingOf(
  prisma: Pick<PrismaClient, 'courseAssignment' | 'timetableSlot'>,
  lecturerId: string,
  semester: Prisma.SemesterWhereInput,
): Promise<Teaching[]> {
  const [assigned, slots] = await Promise.all([
    prisma.courseAssignment.findMany({
      where: { lecturerId, semester },
      select: { courseId: true, semesterId: true, sectionId: true },
    }),
    prisma.timetableSlot.findMany({
      where: { lecturerId, courseId: { not: null }, OR: [{ semesterId: null }, { semester }] },
      select: { courseId: true, semesterId: true, sectionId: true },
    }),
  ]);
  return mergeTeaching(assigned, slots as Row[]);
}

interface Row {
  courseId: string;
  semesterId: string | null;
  sectionId: string | null;
}

export function mergeTeaching(assigned: Row[], slots: Row[]): Teaching[] {
  const found = new Map<string, { courseId: string; semesterId: string | null; whole: boolean; classes: Set<string> }>();
  const entry = ({ courseId, semesterId }: Row) => {
    const key = `${courseId}:${semesterId ?? ''}`;
    if (!found.has(key)) found.set(key, { courseId, semesterId, whole: false, classes: new Set() });
    return found.get(key)!;
  };
  for (const row of assigned) {
    const e = entry(row);
    if (row.sectionId) e.classes.add(row.sectionId);
    else e.whole = true;
  }
  for (const row of slots) {
    // An undated, semester-less entry adds nothing once the course is known from elsewhere.
    if (!row.semesterId && !row.sectionId && [...found.values()].some((e) => e.courseId === row.courseId)) continue;
    const e = entry(row);
    if (row.sectionId) e.classes.add(row.sectionId);
  }
  return [...found.values()].map(({ courseId, semesterId, whole, classes }) => ({
    courseId,
    semesterId,
    sectionIds: whole || !classes.size ? null : [...classes],
  }));
}

/** Matches no row. Prisma ignores an empty OR once it is nested, which would match every row. */
export const NOTHING = { id: { in: [] as string[] } };

/** The course registrations of the students those classes hold. */
export function registrationsOf(teaching: Teaching[], courseId?: string): Prisma.StudentEnrollmentWhereInput {
  const rows = teaching.filter((t) => !courseId || t.courseId === courseId);
  if (!rows.length) return NOTHING;
  return {
    OR: rows.map((t) => ({
      courseId: t.courseId,
      ...(t.semesterId && { semesterId: t.semesterId }),
      ...(t.sectionIds && { studentProfile: { classMemberships: { some: { sectionId: { in: t.sectionIds } } } } }),
    })),
  };
}

/** The classes a lecturer is limited to for a course; null when they have the whole course. */
export function classesOf(teaching: Teaching[], courseId: string): string[] | null {
  const rows = teaching.filter((t) => t.courseId === courseId);
  if (!rows.length) return [];
  if (rows.some((t) => !t.sectionIds)) return null;
  return [...new Set(rows.flatMap((t) => t.sectionIds!))];
}
