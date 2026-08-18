import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateCampusDto, UpdateCampusDto } from './dto/campus.dto';

@Injectable()
export class CampusesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async findAll() {
    return this.prisma.campus.findMany({
      orderBy: { name: 'asc' },
      include: {
        _count: {
          select: { users: true, studentProfiles: true, employees: true, feeStructures: true, admissionApplications: true },
        },
      },
    });
  }

  async findById(id: string) {
    const campus = await this.prisma.campus.findUnique({
      where: { id },
      include: {
        _count: {
          select: { users: true, studentProfiles: true, employees: true, feeStructures: true, admissionApplications: true },
        },
      },
    });
    if (!campus) throw new NotFoundException('Campus not found');
    return campus;
  }

  async create(dto: CreateCampusDto, actorId?: string) {
    if (dto.shortName) {
      const existing = await this.prisma.campus.findFirst({ where: { shortName: dto.shortName } });
      if (existing) {
        throw new BadRequestException(`A campus with short name "${dto.shortName}" already exists`);
      }
    }
    try {
      const campus = await this.prisma.campus.create({ data: dto });
      await this.audit.record({
        userId: actorId,
        action: 'campus.create',
        entityType: 'Campus',
        entityId: campus.id,
        meta: { ...dto },
      });
      return this.findById(campus.id);
    } catch (err) {
      this.rethrow(err);
    }
  }

  async update(id: string, dto: UpdateCampusDto, actorId?: string) {
    await this.findById(id);
    if (dto.shortName !== undefined) {
      const clash = await this.prisma.campus.findFirst({
        where: { shortName: dto.shortName, id: { not: id } },
      });
      if (clash) {
        throw new BadRequestException(`Another campus already uses the short name "${dto.shortName}"`);
      }
    }
    try {
      const campus = await this.prisma.campus.update({ where: { id }, data: dto });
      await this.audit.record({
        userId: actorId,
        action: 'campus.update',
        entityType: 'Campus',
        entityId: id,
        meta: { ...dto },
      });
      return this.findById(campus.id);
    } catch (err) {
      this.rethrow(err);
    }
  }

  async remove(id: string, actorId?: string) {
    await this.findById(id);
    const relations = await this.prisma.campus.findUnique({
      where: { id },
      select: { _count: { select: { users: true, studentProfiles: true, employees: true, feeStructures: true, discounts: true, admissionApplications: true } } },
    });
    const locked = relations?._count ?? { users: 0, studentProfiles: 0, employees: 0, feeStructures: 0, discounts: 0, admissionApplications: 0 };
    if (locked.users + locked.studentProfiles + locked.employees + locked.feeStructures + locked.discounts + locked.admissionApplications > 0) {
      throw new BadRequestException(
        'Campus is still in use. Users, students, employees, fee structures or admissions are attached to it — mark it inactive instead of deleting.',
      );
    }
    await this.prisma.campus.delete({ where: { id } });
    await this.audit.record({
      userId: actorId,
      action: 'campus.delete',
      entityType: 'Campus',
      entityId: id,
    });
    return { ok: true };
  }

  private rethrow(err: unknown): never {
    if (err instanceof Prisma.PrismaClientKnownRequestError) {
      if (err.code === 'P2002') {
        throw new BadRequestException('A campus with that short name already exists');
      }
    }
    throw err;
  }
}