import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, StudentGender } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { RegisterStudentDto } from './dto/registrar.dto';

const PASSWORD_ROUNDS = 12;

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
        intakeYear: dto.intakeYear,
        programId: dto.programId,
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