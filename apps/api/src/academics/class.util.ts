import { BadRequestException, NotFoundException } from '@nestjs/common';
import { MovementType, Prisma, SemesterStatus } from '@prisma/client';

type Db = Prisma.TransactionClient;

/** Classes of a finished semester are history and are never rewritten. */
export const FINISHED: SemesterStatus[] = ['COMPLETED', 'CLOSED'];
export const OPEN_SEMESTER: Prisma.SemesterWhereInput = { status: { notIn: FINISHED } };

/** The semester running now; null between semesters. */
export async function currentSemesterId(db: Db) {
  const semester = await db.semester.findFirst({
    where: { status: 'ACTIVE' },
    orderBy: { startDate: 'desc' },
    select: { id: true },
  });
  return semester?.id ?? null;
}

/** A class that students may still be put in. */
export async function openClass(db: Db, sectionId: string) {
  const section = await db.batchSection.findUnique({
    where: { id: sectionId },
    include: { batch: true, semester: true },
  });
  if (!section) throw new NotFoundException('Class not found');
  if (!section.semester) {
    throw new BadRequestException(`${section.name} has no academic semester. Edit the class first`);
  }
  if (FINISHED.includes(section.semester.status)) {
    throw new BadRequestException(`${section.semester.name} has finished, so its classes cannot change`);
  }
  if (section.batch.status === 'CLOSED') throw new BadRequestException(`${section.batch.name} is closed`);
  if (!section.active) throw new BadRequestException(`${section.name} is inactive`);
  return { ...section, semester: section.semester };
}

export type OpenClass = Awaited<ReturnType<typeof openClass>>;

/**
 * Puts students in a class for its semester. With `move`, a student already in another
 * class of that semester is transferred; without it, that is refused. Callers must hold
 * the lock on the batch row so two requests cannot both take the last place.
 */
export async function seat(
  tx: Db,
  section: OpenClass,
  students: { id: string; studentId: string }[],
  actorId: string,
  options: { move?: boolean; reason?: string } = {},
) {
  const current = await tx.classMembership.findMany({
    where: { semesterId: section.semesterId!, studentProfileId: { in: students.map((s) => s.id) } },
    include: { section: { select: { name: true } } },
  });
  const byStudent = new Map(current.map((m) => [m.studentProfileId, m]));
  const elsewhere = students.filter((s) => {
    const held = byStudent.get(s.id);
    return held && held.sectionId !== section.id;
  });
  if (!options.move && elsewhere.length) {
    const names = elsewhere.map((s) => `${s.studentId} (${byStudent.get(s.id)!.section.name})`).join(', ');
    throw new BadRequestException(`Already in a class for ${section.semester.name}: ${names}. Transfer them instead`);
  }

  const placing = students.filter((s) => byStudent.get(s.id)?.sectionId !== section.id);
  if (!placing.length) return 0;
  if (section.capacity) {
    const taken = await tx.classMembership.count({ where: { sectionId: section.id } });
    if (taken + placing.length > section.capacity) {
      throw new BadRequestException(
        `${section.name} has ${Math.max(section.capacity - taken, 0)} free places; ${placing.length} students were selected`,
      );
    }
  }

  for (const { id } of placing) {
    await tx.classMembership.upsert({
      where: { studentProfileId_semesterId: { studentProfileId: id, semesterId: section.semesterId! } },
      update: { sectionId: section.id, assignedBy: actorId, updatedAt: new Date() },
      create: { studentProfileId: id, semesterId: section.semesterId!, sectionId: section.id, assignedBy: actorId },
    });
  }
  const ids = placing.map((s) => s.id);
  // A registration made before the class was chosen still records it.
  await tx.semesterEnrollment.updateMany({
    where: { studentProfileId: { in: ids }, semesterId: section.semesterId!, status: 'ENROLLED' },
    data: { sectionName: section.name },
  });
  await tx.studentMovement.createMany({
    data: placing.map((s) => ({
      studentProfileId: s.id,
      type: MovementType.SECTION,
      fromLabel: byStudent.get(s.id)?.section.name,
      toLabel: `${section.name} (${section.semester.name})`,
      reason: options.reason,
      createdBy: actorId,
    })),
  });
  return placing.length;
}

/** Takes students out of classes of unfinished semesters. Finished ones are left alone. */
export async function unseat(
  tx: Db,
  studentProfileIds: string[],
  actorId: string,
  options: { where?: Prisma.ClassMembershipWhereInput; reason?: string } = {},
) {
  const rows = await tx.classMembership.findMany({
    where: {
      AND: [{ studentProfileId: { in: studentProfileIds }, semester: OPEN_SEMESTER }, options.where ?? {}],
    },
    include: { section: { select: { name: true } }, semester: { select: { name: true } } },
  });
  if (!rows.length) return 0;
  await tx.classMembership.deleteMany({ where: { id: { in: rows.map((r) => r.id) } } });
  for (const row of rows) {
    await tx.semesterEnrollment.updateMany({
      where: { studentProfileId: row.studentProfileId, semesterId: row.semesterId, status: 'ENROLLED' },
      data: { sectionName: null },
    });
  }
  await tx.studentMovement.createMany({
    data: rows.map((row) => ({
      studentProfileId: row.studentProfileId,
      type: MovementType.SECTION,
      fromLabel: `${row.section.name} (${row.semester.name})`,
      toLabel: 'No class',
      reason: options.reason,
      createdBy: actorId,
    })),
  });
  return rows.length;
}
