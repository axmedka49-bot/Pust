import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ConflictsService, sessionInclude } from './conflicts.service';
import { SlotCreateDto, SlotUpdateDto } from './dto/timetable.dto';
import { Session } from './timetable.rules';

type Tx = Prisma.TransactionClient;

interface Input {
  semesterId: string | null;
  courseId: string | null;
  sectionId: string | null;
  roomId: string | null;
  lecturerId: string | null;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  date: Date | null;
  title: string | null;
  notes: string | null;
}

const EMPTY: Input = {
  semesterId: null,
  courseId: null,
  sectionId: null,
  roomId: null,
  lecturerId: null,
  dayOfWeek: 1,
  startTime: '',
  endTime: '',
  date: null,
  title: null,
  notes: null,
};

/** Bookings are made one at a time, so two requests cannot take the same room. */
export function lockTimetable(tx: Tx) {
  return tx.$executeRaw`SELECT pg_advisory_xact_lock(727009)`;
}

@Injectable()
export class SlotsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly conflicts: ConflictsService,
  ) {}

  async findAll(params: {
    page?: number;
    limit?: number;
    semesterId?: string;
    courseId?: string;
    sectionId?: string;
    lecturerId?: string;
    roomId?: string;
    dayOfWeek?: string;
  }) {
    const page = Math.max(params.page || 1, 1);
    const limit = Math.min(Math.max(params.limit || 50, 1), 200);
    const where: Prisma.TimetableSlotWhereInput = {
      semesterId: params.semesterId || undefined,
      courseId: params.courseId || undefined,
      sectionId: params.sectionId || undefined,
      lecturerId: params.lecturerId || undefined,
      roomId: params.roomId || undefined,
      dayOfWeek: Number(params.dayOfWeek) || undefined,
    };

    const [total, data] = await this.prisma.$transaction([
      this.prisma.timetableSlot.count({ where }),
      this.prisma.timetableSlot.findMany({
        where,
        include: sessionInclude,
        orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async findById(id: string) {
    const slot = await this.prisma.timetableSlot.findUnique({ where: { id }, include: sessionInclude });
    if (!slot) throw new NotFoundException('Class not found');
    return slot;
  }

  async create(dto: SlotCreateDto, actorId?: string) {
    const input = this.merge(EMPTY, dto);
    if (!input.semesterId && !input.date) throw new BadRequestException('Choose a semester for a weekly class');
    const slot = await this.prisma.$transaction(async (tx) => {
      await lockTimetable(tx);
      await this.verify(tx, input);
      return tx.timetableSlot.create({ data: input });
    });
    await this.trace('create', slot.id, actorId);
    return this.findById(slot.id);
  }

  async update(id: string, dto: SlotUpdateDto, actorId?: string) {
    await this.prisma.$transaction(async (tx) => {
      await lockTimetable(tx);
      const existing = await tx.timetableSlot.findUnique({ where: { id } });
      if (!existing) throw new NotFoundException('Class not found');
      const { id: _id, createdAt: _created, updatedAt: _updated, ...current } = existing;
      const input = this.merge(current, dto);
      await this.verify(tx, input, id);
      await tx.timetableSlot.update({ where: { id }, data: input });
    });
    await this.trace('update', id, actorId);
    return this.findById(id);
  }

  async remove(id: string, actorId?: string) {
    await this.findById(id);
    await this.prisma.timetableSlot.delete({ where: { id } });
    await this.trace('delete', id, actorId);
    return { removed: true };
  }

  /** Applies the fields that were sent; null clears one, absent leaves it. */
  private merge(base: Input, dto: SlotUpdateDto): Input {
    const sent = Object.fromEntries(Object.entries(dto).filter(([, v]) => v !== undefined));
    const next = { ...base, ...sent } as Input & { date: Date | string | null };
    const date = next.date ? new Date(next.date) : null;
    return {
      ...next,
      date,
      // A dated class falls on its date's weekday, whatever was chosen.
      dayOfWeek: date ? date.getUTCDay() || 7 : next.dayOfWeek,
    };
  }

  private async verify(tx: Tx, input: Input, id?: string) {
    if (!input.dayOfWeek || !input.startTime || !input.endTime) {
      throw new BadRequestException('Day, start time and end time are required');
    }
    if (input.startTime >= input.endTime) throw new BadRequestException('The class must end after it starts');
    if (!input.courseId && !input.title?.trim()) throw new BadRequestException('Choose a course or give a title');
    if (input.sectionId && !input.courseId) throw new BadRequestException('A class needs a course');

    const [semester, course, section, room, lecturer] = await Promise.all([
      input.semesterId ? tx.semester.findUnique({ where: { id: input.semesterId } }) : null,
      input.courseId ? tx.course.findUnique({ where: { id: input.courseId } }) : null,
      input.sectionId ? tx.batchSection.findUnique({ where: { id: input.sectionId } }) : null,
      input.roomId ? tx.room.findUnique({ where: { id: input.roomId } }) : null,
      input.lecturerId
        ? tx.user.findFirst({ where: { id: input.lecturerId, roles: { some: { key: 'LECTURER' } } } })
        : null,
    ]);
    if (input.semesterId && !semester) throw new BadRequestException('Semester not found');
    if (semester && (semester.status === 'COMPLETED' || semester.status === 'CLOSED')) {
      throw new BadRequestException(`${semester.name} is ${semester.status.toLowerCase()}`);
    }
    if (input.courseId && !course) throw new BadRequestException('Course not found');
    if (input.sectionId && !section) throw new BadRequestException('Class not found');
    if (section?.semesterId && input.semesterId && section.semesterId !== input.semesterId) {
      throw new BadRequestException(`${section.name} belongs to another semester`);
    }
    if (input.roomId && !room?.active) throw new BadRequestException('Room not found or inactive');
    if (input.lecturerId && !lecturer) throw new BadRequestException('Choose a user with the lecturer role');
    if (input.date && semester && (input.date < semester.startDate || input.date > semester.endDate)) {
      throw new BadRequestException(`The date is outside ${semester.name}`);
    }

    const session: Session = { ...input, id, semester, course, room };
    const conflicts = await this.conflicts.check(session, tx);
    if (conflicts.length) {
      throw new BadRequestException({ message: conflicts.map((c) => c.message).join('. '), conflicts });
    }
  }

  private async trace(action: string, entityId: string, userId?: string) {
    await this.audit.record({ userId, action: `timetable.slot.${action}`, entityType: 'TimetableSlot', entityId });
  }
}
