import { Prisma } from '@prisma/client';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { StudentStatus } from '@prisma/client';
import { AcademicOperationsService } from '../academics/academic-operations.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ClearanceService } from '../finance/clearance.service';
import { GraduateStudentDto } from './dto/registrar.dto';

@Injectable()
export class GraduationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly ops: AcademicOperationsService,
    private readonly clearance: ClearanceService,
  ) {}

  /** Eligibility audit across students (reuses the graduation-audit engine). */
  async candidates(programId?: string) {
    return this.ops.auditAll(programId);
  }

  async listGraduated(scope: Prisma.StudentProfileWhereInput) {
    const records = await this.prisma.studentGraduation.findMany({
      where: { studentProfile: scope },
      include: { studentProfile: { include: { user: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return { data: records };
  }

  async graduate(studentProfileId: string, dto: GraduateStudentDto, actorId?: string) {
    const profile = await this.prisma.studentProfile.findUnique({ where: { id: studentProfileId } });
    if (!profile) throw new NotFoundException('Student profile not found');
    // The screen only offers eligible students, but the rule has to hold here too.
    const awarded = await this.prisma.studentGraduation.findUnique({ where: { studentProfileId } });
    if (!awarded) {
      const { eligible, requirements } = await this.ops.auditStudentById(studentProfileId);
      if (!eligible) {
        const missing = requirements.missingCourses.length
          ? `; not passed: ${requirements.missingCourses.join(', ')}`
          : '';
        throw new BadRequestException(
          `Not eligible to graduate: ${requirements.earnedCredits} of ${requirements.requiredCredits} credits${missing}`,
        );
      }
    }
    // Money owed stops a graduation unless someone with the authority writes down why it goes ahead.
    const money = await this.clearance.ensure(studentProfileId, 'GRADUATION', dto.clearanceOverrideReason);

    const graduation = await this.prisma.studentGraduation.upsert({
      where: { studentProfileId },
      update: {
        degree: dto.degree ?? undefined,
        classification: dto.classification ?? undefined,
        ceremonyDate: dto.ceremonyDate ? new Date(dto.ceremonyDate) : undefined,
        awardDate: dto.awardDate ? new Date(dto.awardDate) : undefined,
        notes: dto.notes ?? undefined,
        createdBy: actorId,
      },
      create: {
        studentProfileId,
        degree: dto.degree,
        classification: dto.classification,
        ceremonyDate: dto.ceremonyDate ? new Date(dto.ceremonyDate) : undefined,
        awardDate: dto.awardDate ? new Date(dto.awardDate) : undefined,
        notes: dto.notes,
        createdBy: actorId,
      },
    });

    await this.prisma.studentProfile.update({
      where: { id: studentProfileId },
      data: { status: StudentStatus.GRADUATED },
    });

    // A graduate joins the alumni list, so it is not left empty.
    await this.prisma.studentAlumni.upsert({
      where: { studentProfileId },
      update: {},
      create: { studentProfileId },
    });

    await this.audit.record({
      userId: actorId,
      action: 'registrar.graduate',
      entityType: 'StudentProfile',
      entityId: studentProfileId,
      meta: { degree: dto.degree, financialClearance: money.status, clearanceOverrideReason: money.blocked ? dto.clearanceOverrideReason : undefined },
    });
    return graduation;
  }
}