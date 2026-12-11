import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { RoomCreateDto, RoomUpdateDto } from './dto/timetable.dto';

@Injectable()
export class RoomsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async findAll(params: { page?: number; limit?: number; search?: string; active?: string; type?: string }) {
    const page = Math.max(params.page ?? 1, 1);
    const limit = Math.min(Math.max(params.limit ?? 50, 1), 100);
    const where: Prisma.RoomWhereInput = {};

    if (params.search) {
      where.OR = [
        { code: { contains: params.search, mode: 'insensitive' } },
        { name: { contains: params.search, mode: 'insensitive' } },
        { building: { contains: params.search, mode: 'insensitive' } },
      ];
    }
    if (params.active) where.active = params.active === 'true';
    if (params.type) where.type = params.type as never;

    const [total, data] = await this.prisma.$transaction([
      this.prisma.room.count({ where }),
      this.prisma.room.findMany({ where, orderBy: { code: 'asc' }, skip: (page - 1) * limit, take: limit }),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async findById(id: string) {
    const room = await this.prisma.room.findUnique({ where: { id } });
    if (!room) throw new NotFoundException('Room not found');
    return room;
  }

  async create(dto: RoomCreateDto, actorId?: string) {
    const existing = await this.prisma.room.findUnique({ where: { code: dto.code } });
    if (existing) throw new BadRequestException('Room code already exists');
    const room = await this.prisma.room.create({ data: dto });
    await this.audit.record({ userId: actorId, action: 'timetable.room.create', entityType: 'Room', entityId: room.id });
    return room;
  }

  async update(id: string, dto: RoomUpdateDto, actorId?: string) {
    await this.ensureExists(id);
    const room = await this.prisma.room.update({ where: { id }, data: dto });
    await this.audit.record({ userId: actorId, action: 'timetable.room.update', entityType: 'Room', entityId: id });
    return room;
  }

  async remove(id: string, actorId?: string) {
    await this.ensureExists(id);
    const used = await this.prisma.timetableSlot.count({ where: { roomId: id } });
    if (used) {
      throw new BadRequestException(`Cannot delete this room: ${used} class(es) use it. Mark it inactive instead.`);
    }
    await this.prisma.room.delete({ where: { id } });
    await this.audit.record({ userId: actorId, action: 'timetable.room.delete', entityType: 'Room', entityId: id });
    return { removed: true };
  }

  private async ensureExists(id: string) {
    if (!(await this.prisma.room.count({ where: { id } }))) throw new NotFoundException('Room not found');
  }
}