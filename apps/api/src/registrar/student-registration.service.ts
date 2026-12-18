import {
  BadRequestException,
  Injectable,
} from '@nestjs/common';
import { Prisma, StudentGender } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { RegisterStudentDto } from './dto/registrar.dto';


@Injectable()
export class StudentRegistrationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async register(dto: RegisterStudentDto, actorId?: string) {
    const email = dto.email.toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new BadRequestException('An account with this email already exists');

    if (dto.programId) {
      const program = await this.prisma.program.findUnique({ where: { id: dto.programId } });
      if (!program) throw new BadRequestException('Program not found');
    }
    if (dto.campusId) {
      const campus = await this.prisma.campus.findUnique({ where: { id: dto.campusId } });
      if (!campus) throw new BadRequestException('Campus not found');
    }

    // A batch must belong to the chosen program; its admission year fills the intake year.
    let intakeYear = dto.intakeYear;
    let programId = dto.programId;
    if (dto.batchId) {
      const batch = await this.prisma.batch.findUnique({
        where: { id: dto.batchId },
        include: { admissionYear: true },
      });
      if (!batch) throw new BadRequestException('Batch not found');
      if (batch.status === 'CLOSED') throw new BadRequestException('This batch is closed');
      if (programId && programId !== batch.programId) {
        throw new BadRequestException('The batch does not belong to the chosen program');
      }
      programId = batch.programId;
      intakeYear = intakeYear || batch.admissionYear?.name || undefined;
    }

    const reference = await this.nextReference();
    const application = await this.prisma.admissionApplication.create({
      data: {
        reference,
        email,
        firstName: dto.firstName,
        lastName: dto.lastName,
        phone: dto.phone,
        dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : undefined,
        gender: dto.gender ?? StudentGender.NOT_SPECIFIED,
        nationalId: dto.nationalId,
        address: dto.address,
        previousSchool: dto.previousSchool,
        previousResult: dto.previousResult,
        intakeYear,
        programId,
        batchId: dto.batchId,
        programText: dto.program,
        department: dto.department,
        year: dto.yearOfStudy ?? 1,
        campusId: dto.campusId,
        guardians: (dto.guardians ?? []) as unknown as Prisma.InputJsonValue,
        documents: (dto.documents ?? []) as unknown as Prisma.InputJsonValue,
        source: 'REGISTRAR',
        status: 'PENDING',
      },
    });

    await this.audit.record({
      userId: actorId,
      action: 'registrar.student.register',
      entityType: 'AdmissionApplication',
      entityId: application.id,
      meta: { reference, email },
    });

    return {
      application: {
        id: application.id,
        reference,
        email,
        name: `${dto.firstName} ${dto.lastName}`,
        status: application.status,
      },
    };
  }

  private async nextReference(): Promise<string> {
    const year = new Date().getFullYear();
    const count = await this.prisma.admissionApplication.count({
      where: { reference: { startsWith: `APP-${year}-` } },
    });
    return `APP-${year}-${String(count + 1).padStart(4, '0')}`;
  }
}