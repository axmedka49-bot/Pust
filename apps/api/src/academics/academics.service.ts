import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

type Model =
  | 'faculty'
  | 'department'
  | 'program'
  | 'courseCategory'
  | 'course'
  | 'academicYear'
  | 'semester'
  | 'programCourse'
  | 'courseAssignment'
  | 'shift'
  | 'batch';

interface EntityDef {
  model: Model;
  fields: string[];
  include: Record<string, unknown>;
  /** Fields that must be coerced to numbers. */
  intFields?: string[];
  /** Fields that must be coerced to booleans. */
  boolFields?: string[];
  /** Enum fields -> allowed values (stored uppercase). */
  enumFields?: Record<string, string[]>;
}

const DEFS: Record<string, EntityDef> = {
  shifts: {
    model: 'shift',
    fields: ['code', 'name', 'startTime', 'endTime', 'active'],
    include: {},
    boolFields: ['active'],
  },
  batches: {
    model: 'batch',
    fields: ['code', 'name', 'programId', 'intakeYear', 'active'],
    include: { program: true },
    boolFields: ['active'],
  },
  faculties: {
    model: 'faculty',
    fields: ['code', 'name', 'description', 'dean', 'active'],
    include: { departments: true },
    boolFields: ['active'],
  },
  departments: {
    model: 'department',
    fields: ['code', 'name', 'facultyId', 'head', 'description', 'active'],
    include: { faculty: true },
    boolFields: ['active'],
  },
  programs: {
    model: 'program',
    fields: ['code', 'name', 'departmentId', 'level', 'durationYears', 'creditRequirement', 'active'],
    include: { department: true },
    intFields: ['durationYears', 'creditRequirement'],
    boolFields: ['active'],
    enumFields: {
      level: ['CERTIFICATE', 'DIPLOMA', 'BACHELORS', 'MASTERS', 'DOCTORATE'],
    },
  },
  categories: {
    model: 'courseCategory',
    fields: ['code', 'name', 'description', 'active'],
    include: {},
    boolFields: ['active'],
  },
  courses: {
    model: 'course',
    fields: [
      'code', 'title', 'credits', 'active',
      'courseCategoryId', 'facultyId', 'departmentId',
    ],
    include: { faculty: true, departmentInfo: true, courseCategory: true },
    intFields: ['credits'],
    boolFields: ['active'],
  },
  'academic-years': {
    model: 'academicYear',
    fields: ['name', 'startDate', 'endDate', 'isCurrent'],
    include: { semesters: true },
    boolFields: ['isCurrent'],
  },
  semesters: {
    model: 'semester',
    fields: ['name', 'code', 'academicYearId', 'startDate', 'endDate', 'registrationDeadline', 'status', 'isActive'],
    include: { academicYear: true },
    boolFields: ['isActive'],
    enumFields: { status: ['UPCOMING', 'ACTIVE', 'COMPLETED', 'ARCHIVED'] },
  },
  'program-courses': {
    model: 'programCourse',
    fields: ['programId', 'courseId', 'year', 'required'],
    include: { program: true, course: true },
    intFields: ['year'],
    boolFields: ['required'],
  },
  'course-assignments': {
    model: 'courseAssignment',
    fields: ['courseId', 'lecturerId', 'semesterId'],
    include: {
      course: { select: { id: true, code: true, title: true } },
      semester: { select: { id: true, name: true, code: true } },
      lecturer: { select: { id: true, firstName: true, lastName: true, email: true } },
    },
  },
};

@Injectable()
export class AcademicsService {
  private readonly dateFields = ['startDate', 'endDate', 'registrationDeadline'];

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  get definition() {
    return DEFS;
  }

  private delegate(model: Model) {
    return (this.prisma[model] as never) as {
      findMany: (args: Record<string, unknown>) => Promise<unknown>;
      count: (args?: Record<string, unknown>) => Promise<number>;
      create: (args: { data: unknown }) => Promise<unknown>;
      update: (args: { where: { id: string }; data: unknown }) => Promise<unknown>;
      delete: (args: { where: { id: string } }) => Promise<unknown>;
    };
  }

  private pick(fields: string[], body: Record<string, unknown>): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const f of fields) if (body[f] !== undefined) out[f] = body[f];
    return out;
  }

  private dates(data: Record<string, unknown>): Record<string, unknown> {
    const out = { ...data };
    for (const k of this.dateFields) {
      if (typeof out[k] === 'string') out[k] = new Date(out[k] as string);
    }
    return out;
  }

  /** Coerce int/boolean fields and validate enum fields before hitting Prisma. */
  private coerce(def: EntityDef, data: Record<string, unknown>): Record<string, unknown> {
    const out = { ...data };

    for (const f of def.intFields ?? []) {
      const v = out[f];
      if (v === undefined || v === null || v === '') continue;
      const n = Number(v);
      if (Number.isNaN(n)) {
        throw new BadRequestException(`${f} must be a number`);
      }
      out[f] = Math.trunc(n);
    }

    for (const f of def.boolFields ?? []) {
      const v = out[f];
      if (v === undefined || v === null || v === '') continue;
      if (typeof v === 'boolean') continue;
      out[f] = v === 'true' || v === '1' || v === 1;
    }

    for (const [f, allowed] of Object.entries(def.enumFields ?? {})) {
      const v = out[f];
      if (v === undefined || v === null || v === '') continue;
      const norm = String(v).toUpperCase();
      if (!allowed.includes(norm)) {
        throw new BadRequestException(`${f} must be one of: ${allowed.join(', ')}`);
      }
      out[f] = norm;
    }

    return out;
  }

  /** Translate known Prisma errors into friendly 4xx responses. */
  private async handlePrismaError(e: unknown, action: string): Promise<never> {
    if (e instanceof Prisma.PrismaClientKnownRequestError) {
      if (e.code === 'P2002') {
        const target = Array.isArray(e.meta?.target) ? e.meta.target.join(', ') : String(e.meta?.target ?? '');
        throw new BadRequestException(`A record with that ${target} already exists`);
      }
      if (e.code === 'P2003') {
        if (action === 'delete') {
          throw new BadRequestException('Cannot delete: this record is referenced by other records');
        }
        throw new BadRequestException('The linked record does not exist (check foreign key values)');
      }
      if (e.code === 'P2025') {
        throw new NotFoundException('Record not found');
      }
    }
    if (action === 'delete') {
      throw new BadRequestException('Could not delete record (it may be referenced elsewhere)');
    }
    throw new BadRequestException(`Could not ${action} record`);
  }

  async list(path: string, page = 1, limit = 50) {
    const def = DEFS[path];
    if (!def) throw new NotFoundException('Unknown resource');
    const p = Math.max(page, 1);
    const l = Math.min(Math.max(limit, 1), 100);
    const delegate = this.delegate(def.model);
    const total = await delegate.count();
    const data = await delegate.findMany({
      include: def.include,
      skip: (p - 1) * l,
      take: l,
      orderBy: { id: 'asc' },
    });
    return { data, meta: { page: p, limit: l, total, totalPages: Math.ceil(total / l) } };
  }

  async create(path: string, body: Record<string, unknown>, actorId?: string) {
    const def = DEFS[path];
    if (!def) throw new NotFoundException('Unknown resource');
    const data = this.dates(this.coerce(def, this.pick(def.fields, body)));
    try {
      const record = await this.delegate(def.model).create({ data });
      await this.trace(def.model, actorId, 'create');
      return record;
    } catch (e) {
      await this.handlePrismaError(e, 'create');
    }
  }

  async update(path: string, id: string, body: Record<string, unknown>, actorId?: string) {
    const def = DEFS[path];
    if (!def) throw new NotFoundException('Unknown resource');
    const data = this.dates(this.coerce(def, this.pick(def.fields, body)));
    try {
      const record = await this.delegate(def.model).update({ where: { id }, data });
      await this.trace(def.model, actorId, 'update');
      return record;
    } catch (e) {
      await this.handlePrismaError(e, 'update');
    }
  }

  async remove(path: string, id: string, actorId?: string) {
    const def = DEFS[path];
    if (!def) throw new NotFoundException('Unknown resource');
    try {
      await this.delegate(def.model).delete({ where: { id } });
      await this.trace(def.model, actorId, 'delete');
      return { removed: true, id };
    } catch (e) {
      await this.handlePrismaError(e, 'delete');
    }
  }

  private async trace(model: string, actorId?: string, op = 'create') {
    await this.audit.record({ userId: actorId, action: `academic.${op}`, entityType: model });
  }
}