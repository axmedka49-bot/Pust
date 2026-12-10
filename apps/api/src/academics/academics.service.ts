import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { FieldSpec, RESOURCES, ResourceDef, Row } from './resources';

export type ListQuery = Record<string, string | undefined>;

interface Delegate {
  findMany(args: Row): Promise<Row[]>;
  findUnique(args: Row): Promise<Row | null>;
  count(args: Row): Promise<number>;
  create(args: Row): Promise<Row>;
  update(args: Row): Promise<Row>;
  delete(args: Row): Promise<Row>;
}

@Injectable()
export class AcademicsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private resource(path: string): { def: ResourceDef; delegate: Delegate } {
    const def = RESOURCES[path];
    if (!def) throw new NotFoundException('Unknown resource');
    return { def, delegate: (this.prisma as unknown as Record<string, Delegate>)[def.model] };
  }

  async list(path: string, query: ListQuery = {}) {
    const { def, delegate } = this.resource(path);
    const page = Math.max(Number(query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(query.limit) || 50, 1), 100);

    const where: Row = {};
    for (const key of def.filters ?? []) {
      const value = query[key];
      if (value) where[key] = value === 'true' ? true : value === 'false' ? false : value;
    }
    const search = query.search?.trim();
    if (search) {
      where.OR = def.search.map((column) =>
        column
          .split('.')
          .reduceRight<unknown>((inner, key) => ({ [key]: inner }), { contains: search, mode: 'insensitive' }),
      );
    }

    const sort = query.sort && def.sort.includes(query.sort) ? query.sort : def.sort[0];
    const order = query.order === 'asc' || query.order === 'desc' ? query.order : def.sortDesc ? 'desc' : 'asc';

    try {
      const [total, data] = await Promise.all([
        delegate.count({ where }),
        delegate.findMany({
          where,
          include: def.include,
          orderBy: [{ [sort]: order }, { id: 'asc' }],
          skip: (page - 1) * limit,
          take: limit,
        }),
      ]);
      return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientValidationError) {
        throw new BadRequestException('Invalid filter value');
      }
      throw error;
    }
  }

  async create(path: string, body: Row, actorId?: string) {
    const { def, delegate } = this.resource(path);
    const data = this.parse(def, body, true);
    await def.validate?.(data, this.prisma);
    const record = await this.guard(def, () => delegate.create({ data }));
    await def.after?.(record, this.prisma);
    await this.trace(def, 'create', record.id, actorId);
    return record;
  }

  async update(path: string, id: string, body: Row, actorId?: string) {
    const { def, delegate } = this.resource(path);
    const data = this.parse(def, body, false);
    if (def.validate) {
      const current = await delegate.findUnique({ where: { id } });
      if (!current) throw new NotFoundException(`${def.label} not found`);
      await def.validate({ ...current, ...data }, this.prisma, id);
    }
    const record = await this.guard(def, () => delegate.update({ where: { id }, data }));
    await def.after?.(record, this.prisma);
    await this.trace(def, 'update', id, actorId);
    return record;
  }

  async remove(path: string, id: string, actorId?: string) {
    const { def, delegate } = this.resource(path);
    const reason = await def.inUse?.(id, this.prisma);
    if (reason) throw new BadRequestException(`Cannot delete this ${def.label.toLowerCase()}: ${reason}.`);
    await this.guard(def, () => delegate.delete({ where: { id } }));
    await this.trace(def, 'delete', id, actorId);
    return { removed: true, id };
  }

  /** Converts raw input to column values, keeping only declared fields. */
  private parse(def: ResourceDef, body: Row, creating: boolean): Row {
    const data: Row = {};
    for (const [name, spec] of Object.entries(def.fields)) {
      const raw = body?.[name];
      const blank = raw === null || (typeof raw === 'string' && raw.trim() === '');
      if (raw === undefined || blank) {
        if (spec.required && (creating || blank)) throw new BadRequestException(`${name} is required`);
        // A blank optional value clears the column; booleans and defaulted columns are left alone.
        if (blank && !creating && spec.type !== 'bool' && (spec.nullable || !this.hasDefault(spec))) data[name] = null;
        continue;
      }
      data[name] = this.convert(name, spec, raw);
    }
    return data;
  }

  private hasDefault(spec: FieldSpec) {
    return spec.type === 'int' || typeof spec.type === 'object';
  }

  private convert(name: string, spec: FieldSpec, raw: unknown) {
    const fail = (why: string) => new BadRequestException(`${name} ${why}`);
    if (spec.type === 'bool') {
      if (raw === true || raw === 'true') return true;
      if (raw === false || raw === 'false') return false;
      throw fail('must be true or false');
    }
    if (spec.type === 'int') {
      const n = Number(raw);
      if (!Number.isInteger(n)) throw fail('must be a whole number');
      if (spec.min !== undefined && n < spec.min) throw fail(`must be at least ${spec.min}`);
      if (spec.max !== undefined && n > spec.max) throw fail(`must be at most ${spec.max}`);
      return n;
    }
    if (typeof raw !== 'string') throw fail('must be text');
    if (spec.type === 'date') {
      const date = new Date(raw);
      if (Number.isNaN(date.getTime())) throw fail('is not a valid date');
      return date;
    }
    if (typeof spec.type === 'object') {
      if (!spec.type.oneOf.includes(raw)) throw fail(`must be one of: ${spec.type.oneOf.join(', ')}`);
      return raw;
    }
    if (raw.length > 4000) throw fail('is too long');
    return raw.trim();
  }

  /** Translates database constraint errors into readable 4xx responses. */
  private async guard<T>(def: ResourceDef, run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        const label = def.label.toLowerCase();
        if (error.code === 'P2002') {
          const target = ([] as string[]).concat((error.meta?.target as string[]) ?? []).join(' + ');
          throw new BadRequestException(`A ${label} with the same ${target || 'value'} already exists`);
        }
        if (error.code === 'P2003') {
          throw new BadRequestException('A linked record is missing, or other records still depend on this one');
        }
        if (error.code === 'P2025') throw new NotFoundException(`${def.label} not found`);
      }
      throw error;
    }
  }

  private async trace(def: ResourceDef, op: string, id: string, actorId?: string) {
    await this.audit.record({
      userId: actorId,
      action: `academic.${def.model}.${op}`,
      entityType: def.label,
      entityId: id,
    });
  }
}
