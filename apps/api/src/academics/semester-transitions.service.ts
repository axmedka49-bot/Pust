import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class SemesterTransitionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async activate(semesterId: string, actorId?: string) {
    const target = await this.prisma.semester.findUnique({
      where: { id: semesterId },
      include: { academicYear: true },
    });
    if (!target) throw new NotFoundException('Semester not found');
    if (target.status === 'ACTIVE') throw new BadRequestException('Semester is already active');

    const result = await this.prisma.$transaction(async (tx) => {
      // End any currently active semester.
      await tx.semester.updateMany({
        where: { status: 'ACTIVE' },
        data: { status: 'COMPLETED', isActive: false },
      });

      const activated = await tx.semester.update({
        where: { id: semesterId },
        data: { status: 'ACTIVE', isActive: true },
      });

      // Mark the semester's academic year as current and clear others.
      await tx.academicYear.updateMany({
        where: { id: { not: target.academicYearId } },
        data: { isCurrent: false },
      });
      await tx.academicYear.update({
        where: { id: target.academicYearId },
        data: { isCurrent: true },
      });

      return activated;
    });

    await this.audit.record({
      userId: actorId,
      action: 'academic.semester.activate',
      entityType: 'Semester',
      entityId: semesterId,
    });

    return result;
  }

  async complete(semesterId: string, actorId?: string) {
    const target = await this.prisma.semester.findUnique({ where: { id: semesterId } });
    if (!target) throw new NotFoundException('Semester not found');
    if (target.status === 'COMPLETED') throw new BadRequestException('Semester is already completed');

    const result = await this.prisma.semester.update({
      where: { id: semesterId },
      data: { status: 'COMPLETED', isActive: false },
    });

    await this.audit.record({
      userId: actorId,
      action: 'academic.semester.complete',
      entityType: 'Semester',
      entityId: semesterId,
    });

    return result;
  }

  async archive(semesterId: string, actorId?: string) {
    const target = await this.prisma.semester.findUnique({ where: { id: semesterId } });
    if (!target) throw new NotFoundException('Semester not found');

    const result = await this.prisma.semester.update({
      where: { id: semesterId },
      data: { status: 'ARCHIVED', isActive: false },
    });

    await this.audit.record({
      userId: actorId,
      action: 'academic.semester.archive',
      entityType: 'Semester',
      entityId: semesterId,
    });

    return result;
  }
}
