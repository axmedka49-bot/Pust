import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { FINISHED, openClass, seat, unseat } from './class.util';

const PAGE_SIZE = 20;

export interface ClassFilters {
  academicYearId?: string;
  semesterId?: string;
  facultyId?: string;
  departmentId?: string;
  programId?: string;
  batchId?: string;
  shiftId?: string;
  active?: string;
  search?: string;
  page?: string;
}

const include = {
  batch: { include: { program: { include: { department: { include: { faculty: true } } } } } },
  semester: { include: { academicYear: { select: { id: true, name: true } } } },
  shift: { select: { id: true, name: true } },
  coordinator: { select: { id: true, firstName: true, lastName: true } },
  _count: { select: { members: true, courseAssignments: true } },
} satisfies Prisma.BatchSectionInclude;

type ClassRow = Prisma.BatchSectionGetPayload<{ include: typeof include }>;

const shape = (c: ClassRow) => ({
  ...c,
  enrolled: c._count.members,
  remaining: c.capacity === null ? null : Math.max(c.capacity - c._count.members, 0),
  locked: c.semester ? FINISHED.includes(c.semester.status) : false,
});

/** Class lists and their students. Creating and editing classes is the `batch-sections` resource. */
@Injectable()
export class ClassesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(f: ClassFilters) {
    const page = Math.max(Number(f.page) || 1, 1);
    const where: Prisma.BatchSectionWhereInput = {
      semesterId: f.semesterId || undefined,
      batchId: f.batchId || undefined,
      shiftId: f.shiftId || undefined,
      active: f.active ? f.active === 'true' : undefined,
      semester: f.academicYearId ? { academicYearId: f.academicYearId } : undefined,
      batch: {
        programId: f.programId || undefined,
        program:
          f.departmentId || f.facultyId
            ? {
                departmentId: f.departmentId || undefined,
                department: f.facultyId ? { facultyId: f.facultyId } : undefined,
              }
            : undefined,
      },
    };
    if (f.search?.trim()) {
      const contains = { contains: f.search.trim(), mode: 'insensitive' as const };
      where.OR = [{ name: contains }, { code: contains }];
    }
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.batchSection.count({ where }),
      this.prisma.batchSection.findMany({
        where,
        include,
        orderBy: [{ semester: { startDate: 'desc' } }, { batch: { code: 'asc' } }, { name: 'asc' }],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
    ]);
    return {
      data: rows.map(shape),
      meta: { page, limit: PAGE_SIZE, total, totalPages: Math.ceil(total / PAGE_SIZE) },
    };
  }

  async detail(id: string) {
    const row = await this.prisma.batchSection.findUnique({ where: { id }, include });
    if (!row) throw new NotFoundException('Class not found');
    return shape(row);
  }

  async students(id: string, query: { search?: string; page?: string }) {
    await this.find(id);
    return this.page({ classMemberships: { some: { sectionId: id } } }, query);
  }

  /** Students of the class's batch who have no class in its semester. */
  async candidates(id: string, query: { search?: string; page?: string }) {
    const section = await this.find(id);
    if (!section.semesterId) throw new BadRequestException('Give the class an academic semester first');
    return this.page(
      { batchId: section.batchId, status: 'ACTIVE', classMemberships: { none: { semesterId: section.semesterId } } },
      query,
    );
  }

  async assign(id: string, ids: string[], actorId: string) {
    const students = await this.load(ids);
    const moved = await this.prisma.$transaction(async (tx) => {
      const section = await openClass(tx, id);
      await tx.$queryRaw`SELECT id FROM batches WHERE id = ${section.batchId} FOR UPDATE`;
      const outside = students.filter((s) => s.batchId !== section.batchId);
      if (outside.length) throw new BadRequestException(`Not in ${section.batch.name}: ${numbers(outside)}`);
      const inactive = students.filter((s) => s.status !== 'ACTIVE');
      if (inactive.length) throw new BadRequestException(`Not active students: ${numbers(inactive)}`);
      return seat(tx, section, students, actorId);
    });
    return this.done('assign', id, moved, students.length, actorId);
  }

  async transfer(id: string, ids: string[], targetId: string, reason: string | undefined, actorId: string) {
    if (id === targetId) throw new BadRequestException('Choose a different class');
    const students = await this.load(ids);
    const moved = await this.prisma.$transaction(async (tx) => {
      const source = await openClass(tx, id).catch(async (error) => {
        // An inactive class may still be emptied.
        const found = await tx.batchSection.findUnique({ where: { id }, include: { batch: true, semester: true } });
        if (found && !found.active && found.semester && !FINISHED.includes(found.semester.status)) return found;
        throw error;
      });
      const target = await openClass(tx, targetId);
      await tx.$queryRaw`SELECT id FROM batches WHERE id = ${target.batchId} FOR UPDATE`;
      if (source.batchId !== target.batchId || source.semesterId !== target.semesterId) {
        throw new BadRequestException('Students can only move between classes of the same batch and semester');
      }
      const members = await tx.classMembership.count({
        where: { sectionId: id, studentProfileId: { in: students.map((s) => s.id) } },
      });
      if (members !== students.length) throw new BadRequestException('Some students are not in this class');
      return seat(tx, target, students, actorId, { move: true, reason });
    });
    return this.done('transfer', targetId, moved, students.length, actorId);
  }

  async remove(id: string, ids: string[], reason: string | undefined, actorId: string) {
    const section = await this.find(id);
    if (section.semester && FINISHED.includes(section.semester.status)) {
      throw new BadRequestException(`${section.semester.name} has finished, so its classes cannot change`);
    }
    const unique = [...new Set(ids)];
    const moved = await this.prisma.$transaction((tx) =>
      unseat(tx, unique, actorId, { where: { sectionId: id }, reason }),
    );
    return this.done('remove', id, moved, unique.length, actorId);
  }

  private async find(id: string) {
    const section = await this.prisma.batchSection.findUnique({ where: { id }, include: { semester: true } });
    if (!section) throw new NotFoundException('Class not found');
    return section;
  }

  private async load(ids: string[]) {
    const unique = [...new Set(ids)];
    const students = await this.prisma.studentProfile.findMany({
      where: { id: { in: unique } },
      select: { id: true, studentId: true, batchId: true, status: true },
    });
    if (students.length !== unique.length) throw new NotFoundException('One or more students were not found');
    return students;
  }

  private async page(where: Prisma.StudentProfileWhereInput, query: { search?: string; page?: string }) {
    const page = Math.max(Number(query.page) || 1, 1);
    if (query.search?.trim()) {
      const contains = { contains: query.search.trim(), mode: 'insensitive' as const };
      where.OR = [{ studentId: contains }, { user: { firstName: contains } }, { user: { lastName: contains } }];
    }
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.studentProfile.count({ where }),
      this.prisma.studentProfile.findMany({
        where,
        select: { id: true, studentId: true, status: true, user: { select: { firstName: true, lastName: true } } },
        orderBy: { studentId: 'asc' },
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
    ]);
    return {
      data: rows.map(({ user, ...s }) => ({ ...s, name: `${user.firstName} ${user.lastName}` })),
      meta: { page, limit: PAGE_SIZE, total, totalPages: Math.ceil(total / PAGE_SIZE) },
    };
  }

  private async done(kind: string, classId: string, moved: number, selected: number, actorId: string) {
    await this.audit.record({
      userId: actorId,
      action: `academic.class.${kind}`,
      entityType: 'Class',
      entityId: classId,
      meta: { moved, selected },
    });
    return { moved, skipped: selected - moved };
  }
}

const numbers = (students: { studentId: string }[]) => students.map((s) => s.studentId).join(', ');
