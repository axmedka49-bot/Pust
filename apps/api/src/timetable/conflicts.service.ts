import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { clashes, ConflictDraft, Context, limits, Session } from './timetable.rules';

type Db = PrismaService | Prisma.TransactionClient;

export const sessionInclude = {
  semester: { select: { id: true, name: true, startDate: true, endDate: true } },
  course: { select: { id: true, code: true, title: true, credits: true } },
  room: { select: { id: true, code: true, name: true, capacity: true } },
  section: { select: { id: true, name: true, batch: { select: { id: true, code: true } } } },
  lecturer: { select: { id: true, firstName: true, lastName: true } },
} satisfies Prisma.TimetableSlotInclude;

/** Loads what the clash rules need and applies them. */
@Injectable()
export class ConflictsService {
  constructor(private readonly prisma: PrismaService) {}

  policy(db: Db = this.prisma) {
    return db.timetablePolicy.upsert({ where: { id: 'default' }, update: {}, create: {} });
  }

  async context(courseIds: (string | null)[], db: Db = this.prisma): Promise<Context> {
    const ids = [...new Set(courseIds.filter((c): c is string => Boolean(c)))];
    const [rows, windows, policy] = await Promise.all([
      db.studentEnrollment.findMany({
        where: { courseId: { in: ids }, status: 'REGISTERED' },
        select: {
          studentProfileId: true,
          courseId: true,
          semesterId: true,
          studentProfile: { select: { classMemberships: { select: { semesterId: true, sectionId: true } } } },
        },
      }),
      db.lecturerAvailability.findMany({ where: { active: true } }),
      this.policy(db),
    ]);
    return {
      registrations: rows.map(({ studentProfile, ...r }) => ({
        ...r,
        sectionIds: studentProfile.classMemberships
          .filter((m) => !r.semesterId || m.semesterId === r.semesterId)
          .map((m) => m.sectionId),
      })),
      windows,
      enforceRoomCapacity: policy.enforceRoomCapacity,
      enforceLecturerAvailability: policy.enforceLecturerAvailability,
    };
  }

  /** Everything that stands in the way of one new or edited class. */
  async check(session: Session, db: Db = this.prisma): Promise<ConflictDraft[]> {
    const others = await db.timetableSlot.findMany({
      where: { dayOfWeek: session.dayOfWeek, id: session.id ? { not: session.id } : undefined },
      include: sessionInclude,
    });
    const context = await this.context([session.courseId, ...others.map((s) => s.courseId)], db);
    return [...limits(session, context), ...others.flatMap((other) => clashes(session, other, context))];
  }

  /** Every problem in the timetable, or in one semester of it. */
  async detectForSemester(semesterId?: string) {
    const slots = await this.prisma.timetableSlot.findMany({
      where: semesterId ? { OR: [{ semesterId }, { semesterId: null }] } : {},
      include: sessionInclude,
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
    });
    const context = await this.context(slots.map((s) => s.courseId));
    const conflicts: ConflictDraft[] = [];
    slots.forEach((slot, i) => {
      conflicts.push(...limits(slot, context));
      for (const other of slots.slice(i + 1)) {
        // Both sides are named, as neither one is "the new class" here.
        const label = slot.course?.code ?? slot.title ?? 'Session';
        conflicts.push(...clashes(slot, other, context).map((c) => ({ ...c, message: `${label}: ${c.message}` })));
      }
    });
    return { count: conflicts.length, conflicts };
  }
}
