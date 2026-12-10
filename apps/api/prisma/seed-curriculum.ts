import { PrismaClient } from '@prisma/client';

/** Puts a course into a program's initial published curriculum, once. */
export async function seedCurriculumCourse(prisma: PrismaClient, programId: string, courseId: string, year: number) {
  const curriculum = await prisma.programCurriculum.upsert({
    where: { programId_name: { programId, name: 'Initial' } },
    update: {},
    create: { programId, name: 'Initial', status: 'PUBLISHED', publishedAt: new Date() },
  });
  await prisma.curriculumCourse.upsert({
    where: { curriculumId_courseId: { curriculumId: curriculum.id, courseId } },
    update: {},
    create: { curriculumId: curriculum.id, courseId, semesterNumber: (year - 1) * 2 + 1 },
  });
}
