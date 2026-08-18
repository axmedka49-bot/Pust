import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ConflictsService } from './conflicts.service';
import { SlotCreateDto, SlotUpdateDto } from './dto/timetable.dto';

@Injectable()
export class SlotsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly conflicts: ConflictsService,
  ) {}

  async findAll(params: { page?: number; limit?: number; semesterId?: string; courseId?: string; lecturerId?: string; roomId?: string; dayOfWeek?: string }) {
    const page = Math.max(params.page ?? 1, 1);
    const limit = Math.min(Math.max(params.limit ?? 100, 1), 500);
    const where: Prisma.TimetableSlotWhereInput = {};
    if (params.semesterId) where.semesterId = params.semesterId;
    if (params.courseId) where.courseId = params.courseId;
    if (params.lecturerId) where.lecturerId = params.lecturerId;
    if (params.roomId) where.roomId = params.roomId;
    if (params.dayOfWeek) where.dayOfWeek = Number(params.dayOfWeek);

    const [total, data] = await this.prisma.$transaction([
      this.prisma.timetableSlot.count({ where }),
      this.prisma.timetableSlot.findMany({
        where,
        include: {
          course: true,
          room: true,
          semester: true,
          lecturer: { select: { id: true, firstName: true, lastName: true } },
        },
        orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async findById(id: string) {
    const slot = await this.prisma.timetableSlot.findUnique({
      where: { id },
      include: { course: true, room: true, semester: true, lecturer: { select: { id: true, firstName: true, lastName: true } } },
    });
    if (!slot) throw new NotFoundException('Slot not found');
    return slot;
  }

  async create(dto: SlotCreateDto, actorId?: string) {
    this.validateTime(dto.startTime, dto.endTime);
    const result = await this.conflicts.validateProposal({
      dayOfWeek: dto.dayOfWeek,
      startTime: dto.startTime,
      endTime: dto.endTime,
      roomId: dto.roomId ?? null,
      lecturerId: dto.lecturerId ?? null,
      courseId: dto.courseId ?? null,
    });
    if (!result.ok) {
      throw new BadRequestException({
        message: 'Slot conflicts with an existing session',
        conflicts: result.conflicts,
      });
    }

    const slot = await this.prisma.timetableSlot.create({
      data: {
        semesterId: dto.semesterId,
        courseId: dto.courseId,
        roomId: dto.roomId,
        lecturerId: dto.lecturerId,
        dayOfWeek: dto.dayOfWeek,
        startTime: dto.startTime,
        endTime: dto.endTime,
        date: dto.date ? new Date(dto.date) : undefined,
        title: dto.title,
        notes: dto.notes,
      },
    });
    await this.audit.record({ userId: actorId, action: 'timetable.slot.create', entityType: 'TimetableSlot', entityId: slot.id });
    return this.findById(slot.id);
  }

  async update(id: string, dto: SlotUpdateDto, actorId?: string) {
    const existing = await this.ensureExists(id);
    const startTime = dto.startTime ?? existing.startTime;
    const endTime = dto.endTime ?? existing.endTime;
    const dayOfWeek = dto.dayOfWeek ?? existing.dayOfWeek;
    this.validateTime(startTime, endTime);

    const result = await this.conflicts.validateProposal(
      {
        dayOfWeek,
        startTime,
        endTime,
        roomId: dto.roomId ?? existing.roomId,
        lecturerId: dto.lecturerId ?? existing.lecturerId,
        courseId: dto.courseId ?? existing.courseId,
      },
      id,
    );
    if (!result.ok) {
      throw new BadRequestException({ message: 'Slot conflicts with an existing session', conflicts: result.conflicts });
    }
    const slot = await this.prisma.timetableSlot.update({
      where: { id },
      data: {
        semesterId: dto.semesterId,
        courseId: dto.courseId,
        roomId: dto.roomId,
        lecturerId: dto.lecturerId,
        dayOfWeek: dto.dayOfWeek,
        startTime: dto.startTime,
        endTime: dto.endTime,
        date: dto.date ? new Date(dto.date) : undefined,
        title: dto.title,
        notes: dto.notes,
      },
    });
    await this.audit.record({ userId: actorId, action: 'timetable.slot.update', entityType: 'TimetableSlot', entityId: id });
    return this.findById(slot.id);
  }

  async remove(id: string, actorId?: string) {
    await this.ensureExists(id);
    await this.prisma.timetableSlot.delete({ where: { id } });
    await this.audit.record({ userId: actorId, action: 'timetable.slot.delete', entityType: 'TimetableSlot', entityId: id });
    return { removed: true };
  }

  private validateTime(startTime: string, endTime: string) {
    const re = /^\d{2}:\d{2}$/;
    if (!re.test(startTime) || !re.test(endTime)) throw new BadRequestException('Times must be in HH:MM format');
    if (startTime >= endTime) throw new BadRequestException('startTime must be before endTime');
  }

  private async ensureExists(id: string) {
    const slot = await this.prisma.timetableSlot.findUnique({ where: { id } });
    if (!slot) throw new NotFoundException('Slot not found');
    return slot;
  }
}