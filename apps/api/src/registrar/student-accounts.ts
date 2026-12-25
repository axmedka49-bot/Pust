import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

type ProfileData = Omit<Prisma.StudentProfileUncheckedCreateInput, 'id' | 'studentId' | 'userId'>;

/**
 * The next number in the series of the faculty that runs the program, such as F-IT-2026-0001.
 * A student with no program is numbered STU-.
 */
export async function nextStudentNumber(
  db: Prisma.TransactionClient,
  programId: string | null | undefined,
  year = new Date().getFullYear(),
): Promise<string> {
  const program = programId
    ? await db.program.findUnique({
        where: { id: programId },
        select: { department: { select: { faculty: { select: { code: true } } } } },
      })
    : null;
  const code = program?.department.faculty.code.replace(/\s+/g, '').toUpperCase() || 'STU';
  const prefix = `${code}-${year}-`;
  const taken = await db.studentProfile.findMany({
    where: { studentId: { startsWith: prefix } },
    select: { studentId: true },
  });
  // The highest number used, not the count, so a deleted student does not cause a clash.
  const highest = taken.reduce((max, s) => Math.max(max, Number(s.studentId.slice(prefix.length)) || 0), 0);
  return `${prefix}${String(highest + 1).padStart(4, '0')}`;
}

/** Creates the sign-in account and the student record together, or neither. */
export async function createStudentAccount(
  prisma: PrismaService,
  account: { email: string; passwordHash: string; firstName: string; lastName: string; campusId?: string | null },
  profile: ProfileData,
) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            ...account,
            status: 'ACTIVE',
            emailVerified: false,
            mustChangePassword: true,
            roles: { connect: [{ key: 'STUDENT' }] },
          },
        });
        const studentId = await nextStudentNumber(tx, profile.programId);
        return tx.studentProfile.create({ data: { ...profile, studentId, userId: user.id } });
      });
    } catch (e) {
      if (!(e instanceof Prisma.PrismaClientKnownRequestError) || e.code !== 'P2002') throw e;
      const target = String(e.meta?.target ?? '');
      if (target.includes('email')) throw new BadRequestException('An account with this email already exists');
      // Someone else took the number in the same moment: take the next one.
      if (!target.includes('studentId') || attempt >= 5) throw e;
    }
  }
}
