import { Prisma, PrismaClient } from '@prisma/client';

type Db = PrismaClient | Prisma.TransactionClient;

/** A registration whose result has been published is finished, not open. */
export async function closeGraded(db: Db, studentProfileId: string) {
  const [open, graded] = await Promise.all([
    db.studentEnrollment.findMany({ where: { studentProfileId, status: 'REGISTERED' } }),
    db.assessmentGrade.findMany({
      where: { studentProfileId, status: 'PUBLISHED' },
      select: { courseId: true, semesterId: true },
    }),
  ]);
  const done = open.filter((r) =>
    graded.some((g) => g.courseId === r.courseId && (!r.semesterId || g.semesterId === r.semesterId)),
  );
  if (done.length) {
    await db.studentEnrollment.updateMany({
      where: { id: { in: done.map((r) => r.id) } },
      data: { status: 'COMPLETED' },
    });
  }
}

/** Drops registrations and cancels any retake fee on them that nothing has been paid towards. */
export async function dropRegistrations(db: Db, where: Prisma.StudentEnrollmentWhereInput) {
  const rows = await db.studentEnrollment.findMany({ where, include: { invoice: true } });
  let refundNeeded = false;
  for (const row of rows) {
    const unpaid = row.invoice && row.invoice.paidAmount === 0;
    if (row.invoice && !unpaid) refundNeeded = true;
    // A paid fee stays linked, so registering again does not charge twice.
    await db.studentEnrollment.update({
      where: { id: row.id },
      data: { status: 'DROPPED', ...(unpaid && { invoiceId: null }) },
    });
    if (unpaid) await db.invoice.update({ where: { id: row.invoiceId! }, data: { status: 'CANCELLED' } });
  }
  return { dropped: rows.length, refundNeeded };
}

/**
 * Ordinary (first-attempt) course registration. `completed` means the course was
 * already studied, which only the carryover and retake process may repeat.
 */
export async function registerCourse(db: Db, studentProfileId: string, courseId: string, semesterId?: string | null) {
  await closeGraded(db, studentProfileId);
  const rows = await db.studentEnrollment.findMany({ where: { studentProfileId, courseId } });
  const semester = semesterId ?? null;

  const current = rows.find((r) => r.status === 'REGISTERED');
  if (current) {
    if (semester && !current.semesterId) {
      const record = await db.studentEnrollment.update({ where: { id: current.id }, data: { semesterId: semester } });
      return { state: 'unchanged' as const, record };
    }
    return { state: 'unchanged' as const, record: current };
  }

  const done = rows.find((r) => r.status === 'COMPLETED');
  const result = await db.assessmentGrade.findFirst({
    where: { studentProfileId, courseId, status: 'PUBLISHED' },
  });
  if (done || result) return { state: 'completed' as const, record: done ?? rows[0] };

  const dropped = rows.find((r) => r.semesterId === semester);
  if (dropped) {
    const record = await db.studentEnrollment.update({ where: { id: dropped.id }, data: { status: 'REGISTERED' } });
    return { state: 'reactivated' as const, record };
  }
  const record = await db.studentEnrollment.create({
    data: { studentProfileId, courseId, semesterId: semester },
  });
  return { state: 'created' as const, record };
}

export const ALREADY_TAKEN = 'The student has already taken this course. Use Carryover and retakes';
