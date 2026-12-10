import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

/** Academic year lifecycle and program structure. */
@Injectable()
export class CalendarService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async activateYear(id: string, actorId: string) {
    const year = await this.year(id);
    if (year.status === 'CLOSED') throw new BadRequestException('A closed academic year cannot be activated');
    if (year.isCurrent) throw new BadRequestException(`${year.name} is already the current academic year`);
    const running = await this.prisma.semester.findFirst({
      where: { academicYearId: { not: id }, status: 'ACTIVE' },
    });
    if (running) throw new BadRequestException(`Complete ${running.name} before switching the academic year`);

    await this.prisma.$transaction([
      // Previously active years are closed if they have ended, otherwise return to planned.
      this.prisma.academicYear.updateMany({
        where: { id: { not: id }, status: 'ACTIVE', endDate: { lt: new Date() } },
        data: { status: 'CLOSED', isCurrent: false },
      }),
      this.prisma.academicYear.updateMany({
        where: { id: { not: id }, status: 'ACTIVE' },
        data: { status: 'PLANNED' },
      }),
      this.prisma.academicYear.updateMany({ where: { id: { not: id } }, data: { isCurrent: false } }),
      this.prisma.academicYear.update({ where: { id }, data: { isCurrent: true, status: 'ACTIVE' } }),
    ]);
    await this.trace('academicYear.activate', 'Academic year', id, actorId);
    return this.year(id);
  }

  async closeYear(id: string, actorId: string) {
    const year = await this.year(id);
    if (year.status === 'CLOSED') throw new BadRequestException('Academic year is already closed');
    const running = await this.prisma.semester.findFirst({ where: { academicYearId: id, status: 'ACTIVE' } });
    if (running) throw new BadRequestException(`Complete ${running.name} before closing the year`);

    const closed = await this.prisma.academicYear.update({
      where: { id },
      data: { status: 'CLOSED', isCurrent: false },
    });
    await this.trace('academicYear.close', 'Academic year', id, actorId);
    return closed;
  }

  async setProgramLevels(programId: string, levelIds: string[], actorId: string) {
    const [program, found] = await Promise.all([
      this.prisma.program.findUnique({ where: { id: programId } }),
      this.prisma.academicLevel.count({ where: { id: { in: levelIds } } }),
    ]);
    if (!program) throw new NotFoundException('Program not found');
    if (found !== levelIds.length) throw new BadRequestException('One or more levels do not exist');

    await this.prisma.$transaction([
      this.prisma.programAcademicLevel.deleteMany({ where: { programId } }),
      this.prisma.programAcademicLevel.createMany({ data: levelIds.map((levelId) => ({ programId, levelId })) }),
    ]);
    await this.trace('program.levels', 'Program', programId, actorId);
    return { levelIds };
  }

  private async year(id: string) {
    const year = await this.prisma.academicYear.findUnique({ where: { id } });
    if (!year) throw new NotFoundException('Academic year not found');
    return year;
  }

  private async trace(action: string, entityType: string, entityId: string, userId: string) {
    await this.audit.record({ userId, action: `academic.${action}`, entityType, entityId });
  }
}
