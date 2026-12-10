import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Course, Room } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ConflictsService } from './conflicts.service';
import { DAYS, dayLabel, generateTimeSlots, toMinutes } from './timetable.util';
import { AutoScheduleDto } from './dto/timetable.dto';

interface ExistingSlot {
  id: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  roomId: string | null;
  lecturerId: string | null;
  courseId: string | null;
  date: Date | null;
}

@Injectable()
export class TimetableViewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly conflicts: ConflictsService,
  ) {}

  async lecturers() {
    const users = await this.prisma.user.findMany({
      where: { roles: { some: { key: 'LECTURER' } } },
      select: { id: true, firstName: true, lastName: true, email: true },
      orderBy: { lastName: 'asc' },
    });
    return { data: users };
  }

  // ------------------------------------------------------------------- Weekly
  async weekly(semesterId?: string) {
    const semester = semesterId ? await this.prisma.semester.findUnique({ where: { id: semesterId } }) : null;
    const slotRows = await this.prisma.timetableSlot.findMany({
      where: semesterId ? { semesterId } : {},
      include: { course: true, room: true, lecturer: { select: { id: true, firstName: true, lastName: true } } },
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
    });

    const monday = this.startOfMonday(new Date());
    const times = [...new Set(slotRows.map((s) => s.startTime))].sort();
    const days = DAYS.slice(0, 5).map((d) => {
      const date = new Date(monday);
      date.setDate(monday.getDate() + (d.value - 1));
      return {
        day: d.value,
        label: d.label,
        date: date.toISOString().slice(0, 10),
        slots: slotRows.filter(
          (s) => (s.date === null && s.dayOfWeek === d.value) || (s.date !== null && this.sameDate(s.date, date)),
        ),
      };
    });

    return {
      semester: semester ? { id: semester.id, name: semester.name } : null,
      times,
      days,
    };
  }

  // ----------------------------------------------------------------- Calendar
  async calendar(year: number, month: number) {
    const slots = await this.prisma.timetableSlot.findMany({
      include: { course: true, room: true, lecturer: { select: { id: true, firstName: true, lastName: true } } },
    });
    const first = new Date(year, month - 1, 1);
    const cursor = this.startOfMonday(first);
    const weeks = [];

    while (true) {
      const days = [];
      for (let d = 1; d <= 7; d++) {
        const date = new Date(cursor);
        date.setDate(cursor.getDate() + (d - 1));
        const iso = date.toISOString().slice(0, 10);
        days.push({
          date: iso,
          inMonth: date.getFullYear() === year && date.getMonth() === month - 1,
          day: d,
          slots: slots
            .filter((s) => (s.date === null && s.dayOfWeek === d) || (s.date !== null && this.sameDate(s.date, date)))
            .map((s) => this.eventShape(s)),
        });
      }
      weeks.push({ start: cursor.toISOString().slice(0, 10), days });
      cursor.setDate(cursor.getDate() + 7);
      if (cursor.getMonth() > month - 1 || cursor.getFullYear() > year) break;
    }
    return { year, month, weeks: weeks.slice(0, 6) };
  }

  // ------------------------------------------------------------- my schedule
  async mySchedule(userId: string) {
    const profile = await this.prisma.studentProfile.findUnique({ where: { userId }, include: { user: true } });
    if (!profile) throw new NotFoundException('No student profile for this account');
    const enrollments = await this.prisma.studentEnrollment.findMany({
      where: { studentProfileId: profile.id, status: 'REGISTERED' },
      select: { courseId: true },
    });
    const courseIds = enrollments.map((e) => e.courseId);
    const slots = await this.prisma.timetableSlot.findMany({
      where: { courseId: { in: courseIds } },
      include: { course: true, room: true, semester: true, lecturer: { select: { id: true, firstName: true, lastName: true } } },
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
    });
    return {
      student: { id: profile.id, studentId: profile.studentId, name: `${profile.user.firstName} ${profile.user.lastName}` },
      weekly: this.groupByDay(slots.filter((s) => s.date === null)),
      upcoming: slots.filter((s) => s.date !== null && s.date >= new Date()),
    };
  }

  async lecturerSchedule(lecturerId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: lecturerId } });
    if (!user) throw new NotFoundException('Lecturer not found');
    const slots = await this.prisma.timetableSlot.findMany({
      where: { lecturerId },
      include: { course: true, room: true, semester: true, lecturer: { select: { id: true, firstName: true, lastName: true } } },
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
    });
    return {
      lecturer: { id: user.id, name: `${user.firstName} ${user.lastName}` },
      weekly: this.groupByDay(slots.filter((s) => s.date === null)),
      upcoming: slots.filter((s) => s.date !== null && s.date >= new Date()),
    };
  }

  // ---------------------------------------------------------- auto scheduling
  async autoSchedule(dto: AutoScheduleDto, actorId?: string) {
    const semester = await this.prisma.semester.findUnique({ where: { id: dto.semesterId } });
    if (!semester) throw new NotFoundException('Semester not found');

    const courses = dto.courseIds?.length
      ? await this.prisma.course.findMany({ where: { id: { in: dto.courseIds }, active: true } })
      : await this.prisma.course.findMany({ where: { active: true } });
    const rooms = dto.roomIds?.length
      ? await this.prisma.room.findMany({ where: { id: { in: dto.roomIds }, active: true } })
      : await this.prisma.room.findMany({ where: { active: true } });
    if (rooms.length === 0) throw new BadRequestException('No active rooms available for scheduling');

    const sessionsPerCourse = dto.sessionsPerCourse ?? 1;
    const minCapacity = dto.minCapacity ?? 10;
    const existing: ExistingSlot[] = await this.prisma.timetableSlot.findMany();
    const occupied = new Set<string>();
    existing.forEach((s) => {
      if (s.date === null) occupied.add(this.key(s.dayOfWeek, s.startTime, s.endTime, s.roomId));
    });

    const created: { id: string; day: string; start: string; end: string; room: string; course: string }[] = [];
    const unresolved: { courseId: string; code: string; reason: string }[] = [];

    for (const course of courses) {
      const lecturerId = await this.resolveLecturer(course.id, dto.semesterId);
      const courseSlots: { day: number; start: string; end: string }[] = [];
      let placed = 0;

      for (let s = 0; s < sessionsPerCourse; s++) {
        const placement = await this.findPlacement(course, lecturerId, rooms, occupied, existing, courseSlots, minCapacity);
        if (!placement) break;
        const slot = await this.prisma.timetableSlot.create({
          data: {
            semesterId: dto.semesterId,
            courseId: course.id,
            roomId: placement.room.id,
            lecturerId,
            dayOfWeek: placement.day,
            startTime: placement.start,
            endTime: placement.end,
          },
        });
        occupied.add(this.key(placement.day, placement.start, placement.end, placement.room.id));
        courseSlots.push({ day: placement.day, start: placement.start, end: placement.end });
        created.push({
          id: slot.id,
          day: dayLabel(placement.day),
          start: placement.start,
          end: placement.end,
          room: placement.room.code,
          course: course.code,
        });
        placed++;
      }
      if (placed < sessionsPerCourse) {
        unresolved.push({ courseId: course.id, code: course.code, reason: 'No compatible room/time/lecturer combination' });
      }
    }

    await this.audit.record({
      userId: actorId,
      action: 'timetable.auto-schedule',
      entityType: 'TimetableSlot',
      meta: { semesterId: dto.semesterId, created: created.length },
    });
    return { semester: { id: semester.id, name: semester.name }, createdCount: created.length, created, unresolved };
  }

  private async findPlacement(
    course: Course,
    lecturerId: string | null,
    rooms: Room[],
    occupied: Set<string>,
    existing: ExistingSlot[],
    courseSlots: { day: number; start: string; end: string }[],
    minCapacity: number,
  ): Promise<{ room: Room; day: number; start: string; end: string } | null> {
    const times = generateTimeSlots(8, 17, 90);
    const offset = (course.code.length + (course.credits ?? 3)) % 5;

    for (let d = 1; d <= 5; d++) {
      const day = ((d - 1 + offset) % 5) + 1;
      for (const start of times) {
        const end = this.addMinutes(start, 90);
        if (courseSlots.some((c) => c.day === day && c.start === start)) continue;
        if (lecturerId && !(await this.conflicts.lecturerAvailable(lecturerId, day, start, end))) continue;
        if (lecturerId && this.lecturerBusy(existing, lecturerId, day, start, end)) continue;
        if (await this.cohortConflict(course.id, day, start, end, existing)) continue;

        for (const room of rooms) {
          if (room.capacity < minCapacity) continue;
          if (!occupied.has(this.key(day, start, end, room.id))) return { room, day, start, end };
        }
      }
    }
    return null;
  }

  private lecturerBusy(existing: ExistingSlot[], lecturerId: string, day: number, start: string, end: string): boolean {
    return existing.some(
      (s) => s.lecturerId === lecturerId && s.dayOfWeek === day && this.overlap(start, end, s.startTime, s.endTime),
    );
  }

  private async cohortConflict(courseId: string, day: number, start: string, end: string, existing: ExistingSlot[]): Promise<boolean> {
    for (const s of existing) {
      if (s.dayOfWeek !== day) continue;
      if (!this.overlap(start, end, s.startTime, s.endTime)) continue;
      if (s.courseId && s.courseId !== courseId && (await this.conflicts.cohortOverlaps(courseId, s.courseId))) return true;
    }
    return false;
  }

  /** The lecturer assigned to the course for this semester, else the latest assignment. */
  private async resolveLecturer(courseId: string, semesterId?: string): Promise<string | null> {
    const latest = { semester: { startDate: 'desc' as const } };
    const assigned =
      (semesterId
        ? await this.prisma.courseAssignment.findFirst({ where: { courseId, semesterId } })
        : null) ?? (await this.prisma.courseAssignment.findFirst({ where: { courseId }, orderBy: latest }));
    return assigned?.lecturerId ?? null;
  }

  // ------------------------------------------------------------------ helpers
  private groupByDay(slots: { dayOfWeek: number; date: Date | null }[]) {
    return DAYS.map((d) => ({ day: d.value, label: d.label, slots: slots.filter((s) => s.dayOfWeek === d.value) })).filter((g) => g.slots.length > 0);
  }

  private eventShape(s: {
    id: string;
    title: string | null;
    startTime: string;
    endTime: string;
    dayOfWeek: number;
    date: Date | null;
    notes: string | null;
    course: { code: string; title: string } | null;
    room: { code: string } | null;
    lecturer: { firstName: string; lastName: string } | null;
  }) {
    return {
      id: s.id,
      title: s.title ?? s.course?.code ?? 'Session',
      course: s.course?.title ?? null,
      startTime: s.startTime,
      endTime: s.endTime,
      date: s.date ? s.date.toISOString().slice(0, 10) : null,
      room: s.room?.code ?? null,
      lecturer: s.lecturer ? `${s.lecturer.firstName} ${s.lecturer.lastName}` : null,
      notes: s.notes,
    };
  }

  private key(day: number, start: string, end: string, roomId: string | null) {
    return `${day}|${start}|${end}|${roomId ?? 'none'}`;
  }

  private overlap(aStart: string, aEnd: string, bStart: string, bEnd: string) {
    return toMinutes(aStart) < toMinutes(bEnd) && toMinutes(bStart) < toMinutes(aEnd);
  }

  private addMinutes(t: string, mins: number): string {
    const total = toMinutes(t) + mins;
    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
  }

  private startOfMonday(d: Date): Date {
    const date = new Date(d);
    const day = date.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    date.setDate(date.getDate() + diff);
    date.setHours(0, 0, 0, 0);
    return date;
  }

  private sameDate(a: Date, b: Date): boolean {
    return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  }
}