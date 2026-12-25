import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ConflictsService, sessionInclude } from './conflicts.service';
import { AutoScheduleDto, TimetablePolicyDto } from './dto/timetable.dto';
import { lockTimetable } from './slots.service';
import { clashes, limits, Session } from './timetable.rules';
import { DAYS, dayLabel, toMinutes, toTime } from './timetable.util';

export interface ViewFilters {
  semesterId?: string;
  sectionId?: string;
  lecturerId?: string;
  roomId?: string;
  programId?: string;
}

type Slot = Prisma.TimetableSlotGetPayload<{ include: typeof sessionInclude }>;

const order: Prisma.TimetableSlotOrderByWithRelationInput[] = [{ dayOfWeek: 'asc' }, { startTime: 'asc' }];

@Injectable()
export class TimetableViewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly conflicts: ConflictsService,
  ) {}

  /** Everything the timetable screens need to fill their filters and forms. */
  async options() {
    const [semesters, courses, rooms, lecturers, sections, programs] = await Promise.all([
      this.prisma.semester.findMany({
        select: { id: true, name: true, status: true },
        orderBy: { startDate: 'desc' },
      }),
      this.prisma.course.findMany({
        where: { active: true },
        select: { id: true, code: true, title: true },
        orderBy: { code: 'asc' },
      }),
      this.prisma.room.findMany({
        where: { active: true },
        select: { id: true, code: true, name: true, capacity: true },
        orderBy: { code: 'asc' },
      }),
      this.lecturers().then((r) => r.data),
      this.prisma.batchSection.findMany({
        select: {
          id: true,
          name: true,
          semesterId: true,
          semester: { select: { name: true } },
          batch: { select: { code: true } },
        },
        orderBy: [{ semester: { startDate: 'desc' } }, { batch: { code: 'asc' } }, { name: 'asc' }],
      }),
      this.prisma.program.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } }),
    ]);
    return { semesters, courses, rooms, lecturers, sections, programs };
  }

  async lecturers() {
    const users = await this.prisma.user.findMany({
      where: { roles: { some: { key: 'LECTURER' } } },
      select: { id: true, firstName: true, lastName: true, email: true },
      orderBy: { lastName: 'asc' },
    });
    return { data: users };
  }

  policy() {
    return this.conflicts.policy();
  }

  async savePolicy(dto: TimetablePolicyDto, actorId: string) {
    const current = await this.conflicts.policy();
    const sent = Object.fromEntries(Object.entries(dto).filter(([, v]) => v !== undefined));
    const next = { ...current, ...sent };
    if (next.dayStart >= next.dayEnd) throw new BadRequestException('The teaching day must end after it starts');
    if (toMinutes(next.dayEnd) - toMinutes(next.dayStart) < next.sessionMinutes) {
      throw new BadRequestException('One class does not fit into the teaching day');
    }
    const policy = await this.prisma.timetablePolicy.update({ where: { id: 'default' }, data: sent });
    await this.audit.record({
      userId: actorId,
      action: 'timetable.policy.update',
      entityType: 'TimetablePolicy',
      entityId: 'default',
      meta: sent as Prisma.InputJsonObject,
    });
    return policy;
  }

  /** Narrows the timetable to what one semester, section, lecturer, room or program sees. */
  private async where(f: ViewFilters): Promise<Prisma.TimetableSlotWhereInput> {
    const and: Prisma.TimetableSlotWhereInput[] = [];
    if (f.semesterId) and.push({ OR: [{ semesterId: f.semesterId }, { semesterId: null }] });
    if (f.lecturerId) and.push({ lecturerId: f.lecturerId });
    if (f.roomId) and.push({ roomId: f.roomId });

    // A section or program also attends the whole-course classes of its courses.
    const attended = async (student: Prisma.StudentProfileWhereInput) => {
      const rows = await this.prisma.studentEnrollment.findMany({
        where: { status: 'REGISTERED', studentProfile: student, semesterId: f.semesterId || undefined },
        select: { courseId: true },
        distinct: ['courseId'],
      });
      return rows.map((r) => r.courseId);
    };
    if (f.sectionId) {
      const courses = await attended({ classMemberships: { some: { sectionId: f.sectionId } } });
      and.push({ OR: [{ sectionId: f.sectionId }, { sectionId: null, courseId: { in: courses } }] });
    }
    if (f.programId) {
      const courses = await attended({ programId: f.programId });
      and.push({
        OR: [
          { section: { batch: { programId: f.programId } } },
          { sectionId: null, courseId: { in: courses } },
        ],
      });
    }
    return { AND: and };
  }

  async weekly(filters: ViewFilters) {
    const [semester, slots, policy] = await Promise.all([
      filters.semesterId
        ? this.prisma.semester.findUnique({ where: { id: filters.semesterId }, select: { id: true, name: true } })
        : null,
      this.prisma.timetableSlot.findMany({
        where: { AND: [await this.where(filters), { date: null }] },
        include: sessionInclude,
        orderBy: order,
      }),
      this.conflicts.policy(),
    ]);
    const shown = new Set([...policy.teachingDays, ...slots.map((s) => s.dayOfWeek)]);
    return {
      semester,
      times: [...new Set(slots.map((s) => s.startTime))].sort(),
      days: DAYS.filter((d) => shown.has(d.value)).map((d) => ({
        day: d.value,
        label: d.label,
        slots: slots.filter((s) => s.dayOfWeek === d.value),
      })),
    };
  }

  /** A month of classes: weekly ones within their semester, and dated ones. */
  async calendar(year: number, month: number, filters: ViewFilters) {
    if (!(year >= 2000 && year <= 2100 && month >= 1 && month <= 12)) {
      throw new BadRequestException('Invalid month');
    }
    const slots = await this.prisma.timetableSlot.findMany({
      where: await this.where(filters),
      include: sessionInclude,
      orderBy: order,
    });
    // Dates are handled in UTC throughout, as semester and class dates are stored.
    const cursor = new Date(Date.UTC(year, month - 1, 1));
    cursor.setUTCDate(cursor.getUTCDate() - ((cursor.getUTCDay() || 7) - 1));
    const last = Date.UTC(year, month, 0);
    const weeks = [];
    while (cursor.getTime() <= last) {
      const start = cursor.toISOString().slice(0, 10);
      const days = [];
      for (let d = 1; d <= 7; d++) {
        const iso = cursor.toISOString().slice(0, 10);
        days.push({
          date: iso,
          day: d,
          inMonth: cursor.getUTCMonth() === month - 1,
          slots: slots.filter((s) => this.heldOn(s, iso, d)).map((s) => this.eventShape(s)),
        });
        cursor.setUTCDate(cursor.getUTCDate() + 1);
      }
      weeks.push({ start, days });
    }
    return { year, month, weeks };
  }

  private heldOn(s: Slot, iso: string, weekday: number) {
    const day = (d: Date) => d.toISOString().slice(0, 10);
    if (s.date) return day(s.date) === iso;
    if (s.dayOfWeek !== weekday) return false;
    return !s.semester || (day(s.semester.startDate) <= iso && iso <= day(s.semester.endDate));
  }

  /** The classes a student attends: their courses, their semesters, their section. */
  async mySchedule(userId: string) {
    const profile = await this.prisma.studentProfile.findUnique({ where: { userId }, include: { user: true } });
    if (!profile) throw new NotFoundException('No student profile for this account');
    const registered = await this.prisma.studentEnrollment.findMany({
      where: { studentProfileId: profile.id, status: 'REGISTERED' },
      select: { courseId: true, semesterId: true },
    });
    // With no courses there is nothing to show. An empty OR nested in AND would match every class.
    const slots = !registered.length ? [] : await this.prisma.timetableSlot.findMany({
      where: {
        AND: [
          { OR: [{ sectionId: null }, { section: { members: { some: { studentProfileId: profile.id } } } }] },
          {
            OR: registered.map((r) => ({
              courseId: r.courseId,
              ...(r.semesterId && { OR: [{ semesterId: r.semesterId }, { semesterId: null }] }),
            })),
          },
          // Finished semesters drop off the student's week.
          { OR: [{ semesterId: null }, { semester: { status: { notIn: ['COMPLETED', 'CLOSED'] } } }] },
        ],
      },
      include: sessionInclude,
      orderBy: order,
    });
    return {
      student: { id: profile.id, studentId: profile.studentId, name: `${profile.user.firstName} ${profile.user.lastName}` },
      ...this.split(slots),
    };
  }

  async lecturerSchedule(lecturerId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: lecturerId } });
    if (!user) throw new NotFoundException('Lecturer not found');
    const slots = await this.prisma.timetableSlot.findMany({
      where: {
        lecturerId,
        OR: [{ semesterId: null }, { semester: { status: { notIn: ['COMPLETED', 'CLOSED'] } } }],
      },
      include: sessionInclude,
      orderBy: order,
    });
    return { lecturer: { id: user.id, name: `${user.firstName} ${user.lastName}` }, ...this.split(slots) };
  }

  private split(slots: Slot[]) {
    const today = new Date(new Date().toISOString().slice(0, 10));
    const weekly = slots.filter((s) => s.date === null);
    return {
      weekly: DAYS.map((d) => ({
        day: d.value,
        label: d.label,
        slots: weekly.filter((s) => s.dayOfWeek === d.value),
      })).filter((g) => g.slots.length),
      upcoming: slots.filter((s) => s.date !== null && s.date >= today),
    };
  }

  /**
   * Places classes for a semester's courses into the first free time and the
   * smallest room that fits, under the same rules as manual booking.
   */
  async autoSchedule(dto: AutoScheduleDto, actorId?: string) {
    const semester = await this.prisma.semester.findUnique({ where: { id: dto.semesterId } });
    if (!semester) throw new NotFoundException('Semester not found');
    if (semester.status === 'COMPLETED' || semester.status === 'CLOSED') {
      throw new BadRequestException(`${semester.name} is ${semester.status.toLowerCase()}`);
    }
    const sessions = dto.sessionsPerCourse ?? 1;

    const result = await this.prisma.$transaction(
      async (tx) => {
        await lockTimetable(tx);
        const policy = await this.conflicts.policy(tx);
        // Without a choice, only courses that someone is taking or teaching this semester.
        const courses = await tx.course.findMany({
          where: dto.courseIds?.length
            ? { id: { in: dto.courseIds }, active: true }
            : {
                active: true,
                OR: [
                  { enrollments: { some: { semesterId: semester.id, status: 'REGISTERED' } } },
                  { courseAssignments: { some: { semesterId: semester.id } } },
                ],
              },
          orderBy: { code: 'asc' },
        });
        const rooms = await tx.room.findMany({
          where: { active: true, id: dto.roomIds?.length ? { in: dto.roomIds } : undefined },
          orderBy: [{ capacity: 'asc' }, { code: 'asc' }],
        });
        if (!rooms.length) throw new BadRequestException('No active rooms available for scheduling');

        const existing = await tx.timetableSlot.findMany({ include: sessionInclude });
        const placedSlots: Session[] = [...existing];
        const context = await this.conflicts.context(
          [...courses.map((c) => c.id), ...existing.map((s) => s.courseId)],
          tx,
        );
        const created: { id: string; day: string; start: string; end: string; room: string; course: string }[] = [];
        const unresolved: { courseId: string; code: string; reason: string }[] = [];

        for (const course of courses) {
          const days = new Set(
            existing
              .filter((s) => s.courseId === course.id && s.semesterId === semester.id && !s.date && !s.sectionId)
              .map((s) => s.dayOfWeek),
          );
          let have = existing.filter(
            (s) => s.courseId === course.id && s.semesterId === semester.id && !s.date && !s.sectionId,
          ).length;
          // A class lecturer teaches only that class, so is not given the whole-course session.
          const assigned = await tx.courseAssignment.findFirst({
            where: { courseId: course.id, semesterId: semester.id, sectionId: null },
          });
          const students = context.registrations.filter(
            (r) => r.courseId === course.id && (!r.semesterId || r.semesterId === semester.id),
          ).length;

          // The emptiest days first, so classes spread across the week.
          while (have < sessions) {
            const load = (d: number) => placedSlots.filter((s) => s.semesterId === semester.id && s.dayOfWeek === d).length;
            const order = [...policy.teachingDays].sort(
              (a, b) => Number(days.has(a)) - Number(days.has(b)) || load(a) - load(b) || a - b,
            );
            let found: Session | undefined;
            search: for (const dayOfWeek of order) {
              for (
                let m = toMinutes(policy.dayStart);
                m + policy.sessionMinutes <= toMinutes(policy.dayEnd);
                m += policy.sessionMinutes
              ) {
                for (const room of rooms) {
                  if (room.capacity < Math.max(students, dto.minCapacity ?? 0)) continue;
                  const candidate: Session = {
                    semesterId: semester.id,
                    semester,
                    courseId: course.id,
                    course,
                    sectionId: null,
                    roomId: room.id,
                    room,
                    lecturerId: assigned?.lecturerId ?? null,
                    dayOfWeek,
                    startTime: toTime(m),
                    endTime: toTime(m + policy.sessionMinutes),
                    date: null,
                  };
                  if (limits(candidate, context).length) continue;
                  if (placedSlots.some((other) => clashes(candidate, other, context).length)) continue;
                  found = candidate;
                  break search;
                }
              }
            }
            if (!found) break;
            const slot = await tx.timetableSlot.create({
              data: {
                semesterId: semester.id,
                courseId: course.id,
                roomId: found.roomId,
                lecturerId: found.lecturerId,
                dayOfWeek: found.dayOfWeek,
                startTime: found.startTime,
                endTime: found.endTime,
              },
            });
            placedSlots.push({ ...found, id: slot.id });
            days.add(found.dayOfWeek);
            have++;
            created.push({
              id: slot.id,
              day: dayLabel(found.dayOfWeek),
              start: found.startTime,
              end: found.endTime,
              room: found.room!.code,
              course: course.code,
            });
          }
          if (have < sessions) {
            unresolved.push({ courseId: course.id, code: course.code, reason: 'No free time and large enough room' });
          }
        }
        return { created, unresolved };
      },
      { timeout: 60_000 },
    );

    await this.audit.record({
      userId: actorId,
      action: 'timetable.auto-schedule',
      entityType: 'TimetableSlot',
      meta: { semesterId: semester.id, created: result.created.length },
    });
    return { semester: { id: semester.id, name: semester.name }, createdCount: result.created.length, ...result };
  }

  private eventShape(s: Slot) {
    return {
      id: s.id,
      title: s.title ?? s.course?.code ?? 'Session',
      course: s.course?.title ?? null,
      startTime: s.startTime,
      endTime: s.endTime,
      date: s.date ? s.date.toISOString().slice(0, 10) : null,
      room: s.room?.code ?? null,
      section: s.section ? `${s.section.batch.code} ${s.section.name}` : null,
      lecturer: s.lecturer ? `${s.lecturer.firstName} ${s.lecturer.lastName}` : null,
      notes: s.notes,
    };
  }
}
