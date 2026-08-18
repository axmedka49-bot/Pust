import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { SemesterEnrollmentService } from '../academics/semester-enrollment.service';
import { EnrollStudentDto } from './dto/registrar.dto';

@Injectable()
export class EnrollmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly semesterEnrollments: SemesterEnrollmentService,
  ) {}

  async findAll(params: {
    page?: number;
    limit?: number;
    semesterId?: string;
    status?: string;
    search?: string;
    facultyId?: string;
    departmentId?: string;
    courseId?: string;
  }) {
    const page = Math.max(params.page ?? 1, 1);
    const limit = Math.min(Math.max(params.limit ?? 20, 1), 100);
    const where: Prisma.StudentEnrollmentWhereInput = {};

    if (params.semesterId) where.semesterId = params.semesterId;
    if (params.status) where.status = params.status as never;
    if (params.courseId) where.courseId = params.courseId;
    if (params.facultyId || params.departmentId) {
      where.course = {
        ...(params.facultyId ? { facultyId: params.facultyId } : {}),
        ...(params.departmentId ? { departmentId: params.departmentId } : {}),
      };
    }
    if (params.search) {
      where.OR = [
        { studentProfile: { studentId: { contains: params.search, mode: 'insensitive' } } },
        { studentProfile: { user: { firstName: { contains: params.search, mode: 'insensitive' } } } },
        { studentProfile: { user: { lastName: { contains: params.search, mode: 'insensitive' } } } },
        { course: { code: { contains: params.search, mode: 'insensitive' } } },
        { course: { title: { contains: params.search, mode: 'insensitive' } } },
      ];
    }

    const [total, data] = await this.prisma.$transaction([
      this.prisma.studentEnrollment.count({ where }),
      this.prisma.studentEnrollment.findMany({
        where,
        include: {
          studentProfile: { include: { user: true } },
          course: true,
          semesterRef: true,
        },
        orderBy: { enrolledAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async enroll(dto: EnrollStudentDto, actorId?: string) {
    const student = await this.prisma.studentProfile.findUnique({ where: { id: dto.studentProfileId } });
    if (!student) throw new NotFoundException('Student not found');
    const course = await this.prisma.course.findUnique({ where: { id: dto.courseId } });
    if (!course) throw new NotFoundException('Course not found');

    const enrollment = await this.prisma.studentEnrollment.upsert({
      where: { studentProfileId_courseId: { studentProfileId: dto.studentProfileId, courseId: dto.courseId } },
      update: { status: 'REGISTERED', semesterId: dto.semesterId ?? undefined },
      create: {
        studentProfileId: dto.studentProfileId,
        courseId: dto.courseId,
        status: 'REGISTERED',
        semesterId: dto.semesterId ?? undefined,
      },
    });
    if (dto.semesterId) {
      await this.semesterEnrollments.enroll(dto.studentProfileId, dto.semesterId, actorId).catch(() => undefined);
    }
    await this.audit.record({
      userId: actorId,
      action: 'registrar.enroll',
      entityType: 'StudentEnrollment',
      entityId: enrollment.id,
      meta: { courseId: dto.courseId },
    });
    return enrollment;
  }

  async drop(id: string, actorId?: string) {
    const enrollment = await this.prisma.studentEnrollment.findUnique({ where: { id } });
    if (!enrollment) throw new NotFoundException('Enrollment not found');
    if (enrollment.status === 'DROPPED') throw new BadRequestException('Already dropped');
    const dropped = await this.prisma.studentEnrollment.update({
      where: { id },
      data: { status: 'DROPPED' },
    });
    await this.audit.record({
      userId: actorId,
      action: 'registrar.enroll.drop',
      entityType: 'StudentEnrollment',
      entityId: id,
    });
    return dropped;
  }
}