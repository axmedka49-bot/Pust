import { PrismaService } from '../prisma/prisma.service';

const course = { select: { id: true, code: true, title: true, credits: true } } as const;

/**
 * Distinct courses of a program across every released curriculum. Archived
 * versions count because earlier intakes still follow them.
 */
export async function programCourses(prisma: PrismaService, programId: string, courseIds?: string[]) {
  const entries = await prisma.curriculumCourse.findMany({
    where: {
      curriculum: { programId, status: { not: 'DRAFT' } },
      ...(courseIds && { courseId: { in: courseIds } }),
    },
    include: { course },
    distinct: ['courseId'],
    orderBy: { course: { code: 'asc' } },
  });
  return entries.map((e) => e.course);
}

/**
 * Entries of the curriculum a student follows: the one preserved on the student,
 * otherwise the latest published version of the program.
 */
export async function studentCurriculum(prisma: PrismaService, studentProfileId: string) {
  const student = await prisma.studentProfile.findUnique({
    where: { id: studentProfileId },
    select: { programId: true, curriculumId: true },
  });
  let id = student?.curriculumId;
  if (!id && student?.programId) {
    const latest = await prisma.programCurriculum.findFirst({
      where: { programId: student.programId, status: 'PUBLISHED' },
      orderBy: { publishedAt: 'desc' },
      select: { id: true },
    });
    id = latest?.id;
  }
  if (!id) return [];
  return prisma.curriculumCourse.findMany({ where: { curriculumId: id }, include: { course } });
}
