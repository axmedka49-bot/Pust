import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import { Prisma, StudentGender, StudentStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { MovementsService } from '../academics/movements.service';
import {
  ApproveApplicationDto,
  CreateApplicationDto,
  RejectApplicationDto,
  UpdateApplicationDto,
} from './dto/registrar.dto';

const PASSWORD_ROUNDS = 12;

@Injectable()
export class AdmissionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly movements: MovementsService,
  ) {}

  // ------------------------------------------------------------------ Queries
  async findAll(params: {
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
  }) {
    const page = Math.max(params.page ?? 1, 1);
    const limit = Math.min(Math.max(params.limit ?? 20, 1), 100);
    const where: Prisma.AdmissionApplicationWhereInput = {};

    if (params.search) {
      where.OR = [
        { reference: { contains: params.search, mode: 'insensitive' } },
        { firstName: { contains: params.search, mode: 'insensitive' } },
        { lastName: { contains: params.search, mode: 'insensitive' } },
        { email: { contains: params.search, mode: 'insensitive' } },
      ];
    }
    if (params.status) where.status = params.status as never;

    const [total, data] = await this.prisma.$transaction([
      this.prisma.admissionApplication.count({ where }),
      this.prisma.admissionApplication.findMany({
        where,
        include: {
          program: true,
          campus: true,
          studentProfile: { include: { user: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async findById(id: string) {
    const app = await this.prisma.admissionApplication.findUnique({
      where: { id },
      include: {
        program: true,
        campus: true,
        batch: { select: { id: true, name: true, code: true } },
        studentProfile: { include: { guardians: true, documents: true, user: true } },
      },
    });
    if (!app) throw new NotFoundException('Application not found');
    return app;
  }

  // ------------------------------------------------------------------ Create
  async create(dto: CreateApplicationDto, actorId?: string) {
    if (dto.programId) {
      const program = await this.prisma.program.findUnique({ where: { id: dto.programId } });
      if (!program) throw new BadRequestException('Program not found');
    }
    const reference = await this.nextReference();
    const intakeYear = dto.intakeYear ?? String(new Date().getFullYear());

    const application = await this.prisma.admissionApplication.create({
      data: {
        reference,
        email: dto.email.toLowerCase(),
        firstName: dto.firstName,
        lastName: dto.lastName,
        phone: dto.phone,
        dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : undefined,
        gender: dto.gender ?? undefined,
        nationalId: dto.nationalId,
        address: dto.address,
        source: dto.source,
        previousSchool: dto.previousSchool,
        previousResult: dto.previousResult,
        intakeYear,
        year: dto.year ?? 1,
        programId: dto.programId,
        status: 'PENDING',
      },
    });

    await this.audit.record({
      userId: actorId,
      action: 'admission.application.create',
      entityType: 'AdmissionApplication',
      entityId: application.id,
      meta: { reference },
    });
    return application;
  }

  async update(id: string, dto: UpdateApplicationDto, actorId?: string) {
    const app = await this.prisma.admissionApplication.findUnique({ where: { id } });
    if (!app) throw new NotFoundException('Application not found');
    if (app.studentProfileId) {
      throw new BadRequestException('Cannot edit an application that has already been enrolled');
    }

    if (dto.programId) {
      const program = await this.prisma.program.findUnique({ where: { id: dto.programId } });
      if (!program) throw new BadRequestException('Program not found');
    }
    if (dto.campusId) {
      const campus = await this.prisma.campus.findUnique({ where: { id: dto.campusId } });
      if (!campus) throw new BadRequestException('Campus not found');
    }

    const data: Prisma.AdmissionApplicationUpdateInput = {
      firstName: dto.firstName,
      lastName: dto.lastName,
      email: dto.email?.toLowerCase(),
      phone: dto.phone,
      dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : undefined,
      gender: dto.gender,
      nationalId: dto.nationalId,
      address: dto.address,
      source: dto.source,
      previousSchool: dto.previousSchool,
      previousResult: dto.previousResult,
      intakeYear: dto.intakeYear,
      year: dto.year,
      programText: dto.programText,
      department: dto.department,
      program: dto.programId ? { connect: { id: dto.programId } } : undefined,
      notes: dto.notes,
      guardians: dto.guardians ? (dto.guardians as any) : undefined,
      documents: dto.documents ? (dto.documents as any) : undefined,
    };
    if (dto.campusId !== undefined) {
      data.campus = { connect: { id: dto.campusId } };
    }

    const updated = await this.prisma.admissionApplication.update({
      where: { id },
      data,
      include: { program: true, campus: true },
    });
    await this.audit.record({
      userId: actorId,
      action: 'registrar.admission.application.update',
      entityType: 'AdmissionApplication',
      entityId: id,
    });
    return updated;
  }

  // ---------------------------------------------------------- Decision flows
  async review(id: string, actorId?: string) {
    const app = await this.setStatus(id, 'REVIEWING');
    await this.audit.record({ userId: actorId, action: 'registrar.admission.review', entityType: 'AdmissionApplication', entityId: id });
    return app;
  }

  async approve(id: string, dto: ApproveApplicationDto, actorId?: string) {
    const application = await this.prisma.admissionApplication.findUnique({
      where: { id },
      include: { program: true },
    });
    if (!application) throw new NotFoundException('Application not found');
    if (application.status === 'ENROLLED' || application.status === 'REJECTED') {
      throw new BadRequestException(`Cannot approve an application in status ${application.status}`);
    }

    // Check the batch before an account is created, so a bad choice changes nothing.
    const batchId = dto.batchId ?? application.batchId ?? undefined;
    if (batchId) {
      const batch = await this.prisma.batch.findUnique({ where: { id: batchId } });
      if (!batch) throw new BadRequestException('Batch not found');
      if (batch.status === 'CLOSED') throw new BadRequestException('This batch is closed');
      if (application.programId && application.programId !== batch.programId) {
        throw new BadRequestException('The batch does not belong to the applicant\'s program');
      }
    }

    const existingUser = await this.prisma.user.findUnique({
      where: { email: application.email },
    });
    if (existingUser) {
      throw new BadRequestException('An account with this email already exists');
    }

    const tempPassword = randomBytes(6).toString('hex');
    const user = await this.prisma.user.create({
      data: {
        email: application.email,
        passwordHash: await bcrypt.hash(tempPassword, PASSWORD_ROUNDS),
        firstName: application.firstName,
        lastName: application.lastName,
        status: 'ACTIVE',
        emailVerified: false,
        campusId: application.campusId,
        roles: { connect: [{ key: 'STUDENT' }] },
      },
    });

    const studentId = await this.nextStudentId();
    const programName =
      application.program?.name ??
      application.program?.code ??
      application.programText ??
      application.previousResult;
    const guardians = (application.guardians as any[]) ?? [];
    const documents = (application.documents as any[]) ?? [];

    const profile = await this.prisma.studentProfile.create({
      data: {
        studentId,
        userId: user.id,
        campusId: application.campusId,
        dateOfBirth: application.dateOfBirth ?? undefined,
        gender: application.gender ?? StudentGender.NOT_SPECIFIED,
        nationalId: application.nationalId,
        phone: application.phone,
        address: application.address,
        program: programName,
        programId: application.programId,
        department: application.department,
        intakeYear: application.intakeYear,
        status: StudentStatus.ACTIVE,
        enrollmentDate: new Date(),
        guardians: {
          create: guardians.map((g, i) => ({
            name: g.name,
            relationship: g.relationship,
            phone: g.phone,
            email: g.email,
            occupation: g.occupation,
            primaryContact: g.primaryContact ?? i === 0,
          })),
        },
        documents: {
          create: documents.map((d) => ({
            category: d.category ?? 'OTHER',
            name: d.name,
            url: d.url,
            mimeType: d.mimeType,
            size: d.size,
          })),
        },
      },
      include: { guardians: true, documents: true },
    });

    // The student exists now; a full batch must not undo the approval, so report it instead.
    let batchResult: { placed: boolean; message?: string } | undefined;
    if (batchId) {
      try {
        await this.movements.assignBatch(
          { studentProfileIds: [profile.id], batchId, reason: 'Placed on admission' },
          actorId ?? '',
        );
        batchResult = { placed: true };
      } catch (e) {
        batchResult = { placed: false, message: (e as Error).message };
      }
    }

    const updated = await this.prisma.admissionApplication.update({
      where: { id },
      data: {
        batchId: batchId ?? null,
        status: 'ENROLLED',
        studentProfileId: profile.id,
        intakeYear: dto.intakeYear ?? application.intakeYear,
        year: dto.year ?? application.year ?? 1,
        decidedBy: actorId,
        decidedAt: new Date(),
      },
      include: { program: true, campus: true, studentProfile: { include: { user: true } } },
    });

    await this.audit.record({
      userId: actorId,
      action: 'registrar.admission.approve',
      entityType: 'AdmissionApplication',
      entityId: id,
      meta: { studentId, userId: user.id, batchId, batchPlaced: batchResult?.placed },
    });

    return {
      application: updated,
      student: {
        id: profile.id,
        studentId,
        email: application.email,
        status: StudentStatus.ACTIVE,
      },
      credentials: { email: application.email, tempPassword, emailVerified: false },
      batch: batchResult,
    };
  }

  async reject(id: string, dto: RejectApplicationDto, actorId?: string) {
    const app = await this.setStatus(id, 'REJECTED', { notes: dto.reason });
    await this.audit.record({ userId: actorId, action: 'registrar.admission.reject', entityType: 'AdmissionApplication', entityId: id });
    return app;
  }


  // ---------------------------------------------------------------- helpers
  private async setStatus(id: string, status: string, extra: { notes?: string } = {}) {
    await this.ensureExists(id);
    return this.prisma.admissionApplication.update({
      where: { id },
      data: { status: status as never, notes: extra.notes, decidedAt: new Date() },
      include: { program: true },
    });
  }

  private async nextReference(): Promise<string> {
    const year = new Date().getFullYear();
    const count = await this.prisma.admissionApplication.count({
      where: { reference: { startsWith: `APP-${year}-` } },
    });
    return `APP-${year}-${String(count + 1).padStart(5, '0')}`;
  }

  private async nextStudentId(): Promise<string> {
    const year = new Date().getFullYear();
    const count = await this.prisma.studentProfile.count({
      where: { studentId: { startsWith: `STU-${year}-` } },
    });
    return `STU-${year}-${String(count + 1).padStart(4, '0')}`;
  }

  private async ensureExists(id: string) {
    const count = await this.prisma.admissionApplication.count({ where: { id } });
    if (!count) throw new NotFoundException('Application not found');
  }
}