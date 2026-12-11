import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, StudentStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  AddDocumentDto,
  AddGuardianDto,
  AlumniDto,
  CreateStudentDto,
  CreateSuspendDto,
  CreateTransferDto,
  GraduateDto,
  UpdateStudentDto,
  UpdateTransferDto,
  UpsertMedicalDto,
} from './dto/student.dto';
import { StudentStandingService, type StandingInfo } from './student-standing.service';

@Injectable()
export class StudentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly standing: StudentStandingService,
  ) {}

  // ----------------------------------------------------------------- Profile

  async findAll(params: {
    page?: number;
    limit?: number;
    search?: string;
    status?: StudentStatus;
    intakeYear?: string;
    facultyId?: string;
    departmentId?: string;
    courseId?: string;
    programId?: string;
    scope?: Prisma.StudentProfileWhereInput;
  }) {
    const page = Math.max(params.page ?? 1, 1);
    const limit = Math.min(Math.max(params.limit ?? 20, 1), 1000);
    const where: Prisma.StudentProfileWhereInput = {};
    const and: Prisma.StudentProfileWhereInput[] = params.scope ? [params.scope] : [];

    if (params.search) {
      where.OR = [
        { studentId: { contains: params.search, mode: 'insensitive' } },
        { user: { firstName: { contains: params.search, mode: 'insensitive' } } },
        { user: { lastName: { contains: params.search, mode: 'insensitive' } } },
        { program: { contains: params.search, mode: 'insensitive' } },
      ];
    }
    if (params.status) {
      where.status = params.status;
    }
    if (params.intakeYear) {
      where.intakeYear = params.intakeYear;
    }
    if (params.facultyId) {
      and.push({
        OR: [
          { academicProgram: { department: { facultyId: params.facultyId } } },
          { enrollments: { some: { course: { facultyId: params.facultyId } } } },
        ],
      });
    }
    if (params.departmentId) {
      and.push({
        OR: [
          { academicProgram: { departmentId: params.departmentId } },
          { enrollments: { some: { course: { departmentId: params.departmentId } } } },
        ],
      });
    }
    if (params.courseId) {
      and.push({ enrollments: { some: { courseId: params.courseId } } });
    }
    if (params.programId) {
      and.push({ programId: params.programId });
    }
    if (and.length) {
      where.AND = and;
    }

    const [total, data] = await this.prisma.$transaction([
      this.prisma.studentProfile.count({ where }),
      this.prisma.studentProfile.findMany({
        where,
        include: { user: true, campus: true, academicProgram: true },
        orderBy: { studentId: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    const ids = data.map((s) => s.id);
    const [standingMap, semesterMap] = await Promise.all([
      this.standing.standingMap(ids),
      this.standing.currentSemesterMap(ids),
    ]);

    return {
      data: data.map((s) => this.toListSummary(s, standingMap.get(s.id), semesterMap.get(s.id) ?? null)),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findById(id: string) {
    const profile = await this.prisma.studentProfile.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            avatarUrl: true,
          },
        },
        campus: true,
        guardians: { orderBy: { primaryContact: 'desc' } },
        documents: { orderBy: { uploadedAt: 'desc' } },
        medical: true,
        transfers: { orderBy: { createdAt: 'desc' } },
        suspensions: { orderBy: { createdAt: 'desc' } },
        graduation: true,
        alumni: true,
      },
    });
    if (!profile) throw new NotFoundException('Student profile not found');
    const [standing, currentSemester] = await Promise.all([
      this.standing.standing(profile.id),
      this.standing.currentSemester(profile.id),
    ]);
    return {
      ...profile,
      yearOfStudy: standing.year,
      creditsEarned: standing.creditsEarned,
      standing,
      currentSemester,
    };
  }

  async create(dto: CreateStudentDto, actorId?: string) {
    const user = await this.prisma.user.findUnique({ where: { id: dto.userId } });
    if (!user) throw new BadRequestException('User not found');

    const existing = await this.prisma.studentProfile.findUnique({
      where: { userId: dto.userId },
    });
    if (existing) throw new BadRequestException('User already has a student profile');

    const studentId = await this.nextStudentId();

    const profile = await this.prisma.studentProfile.create({
      data: {
        studentId,
        userId: dto.userId,
        campusId: dto.campusId,
        dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : undefined,
        gender: dto.gender,
        nationalId: dto.nationalId,
        phone: dto.phone,
        address: dto.address,
        program: dto.program,
        department: dto.department,
        enrollmentDate: dto.enrollmentDate ? new Date(dto.enrollmentDate) : undefined,
        status: StudentStatus.ACTIVE,
      },
    });

    await this.audit.record({
      userId: actorId,
      action: 'student.profile.create',
      entityType: 'StudentProfile',
      entityId: profile.id,
      meta: { studentId },
    });
    return this.findById(profile.id);
  }

  async update(id: string, dto: UpdateStudentDto, actorId?: string) {
    await this.ensureExists(id);

    let programId: string | null | undefined;
    let programLabel: string | undefined;
    let departmentLabel: string | undefined;
    if (dto.programId !== undefined) {
      if (dto.programId === '' || dto.programId === null) {
        programId = null;
      } else {
        const program = await this.prisma.program.findUnique({
          where: { id: dto.programId },
          include: { department: true },
        });
        if (!program) throw new NotFoundException('Program not found');
        programId = dto.programId;
        programLabel = program.name;
        departmentLabel = program.department.name;
      }
    }

    // A batch belongs to one program, so changing program means leaving the batch.
    let leftBatch: string | undefined;
    let programChanged = false;
    if (programId !== undefined) {
      const current = await this.prisma.studentProfile.findUnique({ where: { id }, include: { batch: true } });
      programChanged = current?.programId !== programId;
      if (current?.batch && current.batch.programId !== programId) leftBatch = current.batch.name;
    }

    const updated = await this.prisma.studentProfile.update({
      where: { id },
      data: {
        ...(programChanged && { curriculumId: null }),
        ...(leftBatch && {
          batchId: null,
          sectionId: null,
          movements: {
            create: {
              type: 'BATCH' as const,
              fromLabel: leftBatch,
              toLabel: 'No batch',
              reason: 'Program changed',
              createdBy: actorId,
            },
          },
        }),
        campusId: dto.campusId,
        dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : undefined,
        gender: dto.gender,
        nationalId: dto.nationalId,
        phone: dto.phone,
        address: dto.address,
        program: programLabel ?? dto.program,
        programId,
        department: departmentLabel ?? dto.department,
        intakeYear: dto.intakeYear,
        status: dto.status,
        currentGpa: dto.currentGpa,
      },
    });
    await this.audit.record({ userId: actorId, action: 'student.profile.update', entityType: 'StudentProfile', entityId: id });
    return updated;
  }

  private async nextStudentId(): Promise<string> {
    const year = new Date().getFullYear();
    const count = await this.prisma.studentProfile.count({
      where: { studentId: { startsWith: `STU-${year}-` } },
    });
    return `STU-${year}-${String(count + 1).padStart(4, '0')}`;
  }

  // ----------------------------------------------------------------- Guardians
  async addGuardian(id: string, dto: AddGuardianDto, actorId?: string) {
    await this.ensureExists(id);
    const guardian = await this.prisma.guardian.create({
      data: { studentProfileId: id, ...dto },
    });
    await this.audit.record({ userId: actorId, action: 'student.guardian.add', entityType: 'StudentProfile', entityId: id });
    return guardian;
  }

  async removeGuardian(profileId: string, guardianId: string, actorId?: string) {
    await this.ensureExists(profileId);
    const deleted = await this.prisma.guardian.deleteMany({
      where: { id: guardianId, studentProfileId: profileId },
    });
    if (!deleted.count) throw new NotFoundException('Guardian not found');
    await this.audit.record({ userId: actorId, action: 'student.guardian.remove', entityType: 'StudentProfile', entityId: profileId });
    return { removed: true };
  }

  // ----------------------------------------------------------------- Documents
  async addDocument(id: string, dto: AddDocumentDto, actorId?: string) {
    await this.ensureExists(id);
    const doc = await this.prisma.studentDocument.create({
      data: { studentProfileId: id, ...dto },
    });
    await this.audit.record({ userId: actorId, action: 'student.document.upload', entityType: 'StudentProfile', entityId: id });
    return doc;
  }

  async verifyDocument(profileId: string, documentId: string, verified: boolean, actorId?: string) {
    await this.ensureExists(profileId);
    const doc = await this.prisma.studentDocument.updateMany({
      where: { id: documentId, studentProfileId: profileId },
      data: { verified },
    });
    if (!doc.count) throw new NotFoundException('Document not found');
    await this.audit.record({ userId: actorId, action: 'student.document.verify', entityType: 'StudentProfile', entityId: profileId, meta: { verified } });
    return { verified };
  }

  async removeDocument(profileId: string, documentId: string, actorId?: string) {
    await this.ensureExists(profileId);
    const deleted = await this.prisma.studentDocument.deleteMany({
      where: { id: documentId, studentProfileId: profileId },
    });
    if (!deleted.count) throw new NotFoundException('Document not found');
    await this.audit.record({ userId: actorId, action: 'student.document.remove', entityType: 'StudentProfile', entityId: profileId });
    return { removed: true };
  }

  // ----------------------------------------------------------------- Medical
  async upsertMedical(id: string, dto: UpsertMedicalDto, actorId?: string) {
    await this.ensureExists(id);
    const medical = await this.prisma.medicalRecord.upsert({
      where: { studentProfileId: id },
      update: { ...dto, createdBy: actorId },
      create: { studentProfileId: id, ...dto, createdBy: actorId },
    });
    await this.audit.record({ userId: actorId, action: 'student.medical.upsert', entityType: 'StudentProfile', entityId: id });
    return medical;
  }

  // ----------------------------------------------------------------- Transfer
  async createTransfer(id: string, dto: CreateTransferDto, actorId?: string) {
    await this.ensureExists(id);
    const transfer = await this.prisma.studentTransfer.create({
      data: { studentProfileId: id, ...dto },
    });
    await this.audit.record({ userId: actorId, action: 'student.transfer.request', entityType: 'StudentProfile', entityId: id });
    return transfer;
  }

  async updateTransfer(profileId: string, transferId: string, dto: UpdateTransferDto, actorId?: string) {
    await this.ensureExists(profileId);
    const data: Prisma.StudentTransferUpdateInput = { notes: dto.notes };
    let newStatus: StudentStatus | undefined;
    if (dto.status) {
      data.status = dto.status;
      data.decidedBy = actorId ?? undefined;
      data.decidedAt = new Date();
      if (dto.status === 'COMPLETED') newStatus = StudentStatus.TRANSFERRED_OUT;
    }
    const transfer = await this.prisma.studentTransfer.update({
      where: { id: transferId, studentProfileId: profileId },
      data,
    });
    if (newStatus) {
      await this.prisma.studentProfile.update({ where: { id: profileId }, data: { status: newStatus } });
    }
    await this.audit.record({ userId: actorId, action: 'student.transfer.update', entityType: 'StudentProfile', entityId: profileId, meta: { status: dto.status } });
    return transfer;
  }

  // ----------------------------------------------------------------- Suspension
  async suspend(id: string, dto: CreateSuspendDto, actorId?: string) {
    await this.ensureExists(id);
    const suspension = await this.prisma.$transaction(async (tx) => {
      const record = await tx.studentSuspension.create({
        data: { studentProfileId: id, reason: dto.reason, startDate: new Date(dto.startDate), endDate: dto.endDate ? new Date(dto.endDate) : undefined, decidedBy: actorId ?? undefined },
      });
      await tx.studentProfile.update({ where: { id }, data: { status: StudentStatus.SUSPENDED } });
      return record;
    });
    await this.audit.record({ userId: actorId, action: 'student.suspend', entityType: 'StudentProfile', entityId: id });
    return suspension;
  }

  async revokeSuspension(profileId: string, suspensionId: string, actorId?: string) {
    const updated = await this.prisma.studentSuspension.updateMany({
      where: { id: suspensionId, studentProfileId: profileId, status: 'ACTIVE' },
      data: { status: 'REVOKED', revokedAt: new Date() },
    });
    if (!updated.count) throw new BadRequestException('No active suspension to revoke');
    await this.prisma.studentProfile.update({ where: { id: profileId }, data: { status: StudentStatus.ACTIVE } });
    await this.audit.record({ userId: actorId, action: 'student.suspend.revoke', entityType: 'StudentProfile', entityId: profileId });
    return { revoked: true };
  }

  // ----------------------------------------------------------------- Graduation
  async graduate(id: string, dto: GraduateDto, actorId?: string) {
    await this.ensureExists(id);
    const graduation = await this.prisma.studentGraduation.upsert({
      where: { studentProfileId: id },
      update: { ...dto, createdBy: actorId, ceremonyDate: dto.ceremonyDate ? new Date(dto.ceremonyDate) : undefined, awardDate: dto.awardDate ? new Date(dto.awardDate) : undefined },
      create: { studentProfileId: id, ...dto, createdBy: actorId, ceremonyDate: dto.ceremonyDate ? new Date(dto.ceremonyDate) : undefined, awardDate: dto.awardDate ? new Date(dto.awardDate) : undefined },
    });
    await this.prisma.studentProfile.update({ where: { id }, data: { status: StudentStatus.GRADUATED } });
    await this.audit.record({ userId: actorId, action: 'student.graduate', entityType: 'StudentProfile', entityId: id });
    return graduation;
  }

  // ----------------------------------------------------------------- Alumni
  async upsertAlumni(id: string, dto: AlumniDto, actorId?: string) {
    await this.ensureExists(id);
    const alumni = await this.prisma.studentAlumni.upsert({
      where: { studentProfileId: id },
      update: dto,
      create: { studentProfileId: id, ...dto },
    });
    if ((await this.prisma.studentProfile.findUnique({ where: { id } }))?.status !== 'ALUMNI') {
      await this.prisma.studentProfile.update({ where: { id }, data: { status: StudentStatus.ALUMNI } });
    }
    await this.audit.record({ userId: actorId, action: 'student.alumni.upsert', entityType: 'StudentProfile', entityId: id });
    return alumni;
  }

  async listAlumni(params: { page?: number; limit?: number; scope?: Prisma.StudentProfileWhereInput }) {
    const page = Math.max(params.page ?? 1, 1);
    const limit = Math.min(Math.max(params.limit ?? 20, 1), 100);
    const [total, data] = await this.prisma.$transaction([
      this.prisma.studentAlumni.count({ where: { studentProfile: params.scope } }),
      this.prisma.studentAlumni.findMany({
        where: { studentProfile: params.scope },
        include: { studentProfile: { include: { user: true } } },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { updatedAt: 'desc' },
      }),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  // ----------------------------------------------------------------- helpers
  private async ensureExists(id: string) {
    const count = await this.prisma.studentProfile.count({ where: { id } });
    if (!count) throw new NotFoundException('Student profile not found');
  }

  private toListSummary(
    s: {
      id: string;
      studentId: string;
      status: string;
      program: string | null;
      programId: string | null;
      department: string | null;
      intakeYear: string | null;
      currentGpa: number | null;
      enrollmentDate: Date | null;
      photoUrl: string | null;
      campus: { id: string; name: string } | null;
      user: { id: string; email: string; firstName: string; lastName: string };
    },
    standing?: StandingInfo,
    currentSemester: { id: string; name: string; code: string; academicYear: { id: string; name: string } } | null = null,
  ) {
    return {
      id: s.id,
      studentId: s.studentId,
      status: s.status,
      program: s.program,
      programId: s.programId,
      department: s.department,
      yearOfStudy: standing?.year ?? null,
      intakeYear: s.intakeYear,
      currentGpa: s.currentGpa,
      creditsEarned: standing?.creditsEarned ?? null,
      standing: standing ?? null,
      currentSemester,
      enrollmentDate: s.enrollmentDate,
      campus: s.campus,
      user: {
        id: s.user.id,
        email: s.user.email,
        firstName: s.user.firstName,
        lastName: s.user.lastName,
      },
    };
  }
}