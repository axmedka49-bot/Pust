import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AvailabilityCreateDto } from './dto/timetable.dto';
import { overlaps } from './timetable.util';

@Injectable()
export class AvailabilityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** All availability grouped by lecturer, or for a single lecturer. */
  async list(lecturerId?: string) {
    const where = lecturerId ? { lecturerId } : {};
    const rows = await this.prisma.lecturerAvailability.findMany({
      where,
      include: { lecturer: { select: { id: true, firstName: true, lastName: true, email: true } } },
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
    });
    if (lecturerId) return { data: rows };
    const byLecturer = new Map<string, typeof rows>();
    for (const r of rows) {
      const key = r.lecturerId;
      if (!byLecturer.has(key)) byLecturer.set(key, []);
      byLecturer.get(key)!.push(r);
    }
    return { data: [...byLecturer.entries()].map(([id, slots]) => ({ lecturer: slots[0].lecturer, slots })) };
  }

  async create(lecturerId: string, dto: AvailabilityCreateDto, actorId?: string) {
    const user = await this.prisma.user.findUnique({ where: { id: lecturerId } });
    if (!user) throw new BadRequestException('Lecturer (user) not found');
    if (dto.startTime >= dto.endTime) throw new BadRequestException('startTime must be before endTime');

    const daySlots = await this.prisma.lecturerAvailability.findMany({ where: { lecturerId, dayOfWeek: dto.dayOfWeek } });
    for (const s of daySlots) {
      if (overlaps(dto.startTime, dto.endTime, s.startTime, s.endTime)) {
        throw new BadRequestException('Overlaps with an existing availability window');
      }
    }

    const availability = await this.prisma.lecturerAvailability.create({
      data: { lecturerId, dayOfWeek: dto.dayOfWeek, startTime: dto.startTime, endTime: dto.endTime, active: dto.active ?? true },
    });
    await this.audit.record({ userId: actorId, action: 'timetable.availability.create', entityType: 'LecturerAvailability', entityId: availability.id });
    return availability;
  }

  async update(id: string, dto: Partial<AvailabilityCreateDto>, actorId?: string) {
    await this.ensureExists(id);
    const availability = await this.prisma.lecturerAvailability.update({ where: { id }, data: dto });
    await this.audit.record({ userId: actorId, action: 'timetable.availability.update', entityType: 'LecturerAvailability', entityId: id });
    return availability;
  }

  async remove(id: string, actorId?: string) {
    await this.ensureExists(id);
    await this.prisma.lecturerAvailability.delete({ where: { id } });
    await this.audit.record({ userId: actorId, action: 'timetable.availability.delete', entityType: 'LecturerAvailability', entityId: id });
    return { removed: true };
  }

  private async ensureExists(id: string) {
    if (!(await this.prisma.lecturerAvailability.count({ where: { id } }))) throw new NotFoundException('Availability not found');
  }
}