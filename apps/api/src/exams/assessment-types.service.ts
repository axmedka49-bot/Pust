import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { SaveComponentsDto } from './dto/sheets.dto';
import { components, REQUIRED_KEYS } from './mark-components';
import { checkTypes, newKey } from './assessment-types';

/** The parts every subject is marked in, which the examination office can set up. */
@Injectable()
export class AssessmentTypesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list() {
    const [parts, policy, counts] = await Promise.all([
      components(this.prisma, { all: true }),
      this.prisma.registrationPolicy.findUnique({ where: { id: 'default' } }),
      this.prisma.examMark.groupBy({ by: ['examId'], _count: { _all: true } }),
    ]);
    const exams = await this.prisma.exam.findMany({
      where: { templateId: { in: parts.map((p) => p.templateId) } },
      select: { id: true, templateId: true },
    });
    const marksOf = new Map<string, number>();
    const perExam = new Map(counts.map((c) => [c.examId, c._count._all]));
    for (const e of exams) marksOf.set(e.templateId!, (marksOf.get(e.templateId!) ?? 0) + (perExam.get(e.id) ?? 0));
    const rows = parts.map((p) => ({
      id: p.templateId,
      key: p.key,
      label: p.label,
      weight: p.weight,
      active: p.active,
      system: p.system,
      required: REQUIRED_KEYS.includes(p.key),
      marks: marksOf.get(p.templateId) ?? 0,
    }));
    return {
      components: rows,
      total: rows.filter((r) => r.active).reduce((n, r) => n + r.weight, 0),
      supplementaryCap: policy?.supplementaryMaxScore ?? null,
    };
  }

  async save(dto: SaveComponentsDto, actorId: string) {
    await this.prisma.$transaction(async (tx) => {
      const current = await this.listIn(tx);
      const { removed } = checkTypes(
        current.map((c) => ({ id: c.id, key: c.key, label: c.label, system: c.system, active: c.active, marks: c.marks })),
        dto.components,
      );
      const taken = new Set(current.map((c) => c.key));

      for (const row of removed) {
        await tx.exam.deleteMany({ where: { templateId: row.id } });
        await tx.examTemplate.delete({ where: { id: row.id } });
        taken.delete(row.key);
      }
      for (const [index, row] of dto.components.entries()) {
        const data = { label: row.label.trim(), weightPct: row.weight, maxMarks: row.weight, active: row.active, sortOrder: index + 1 };
        if (row.id) {
          await tx.examTemplate.update({ where: { id: row.id }, data });
        } else {
          const key = newKey(row.label, taken);
          taken.add(key);
          await tx.examTemplate.create({ data: { ...data, key, type: 'OTHER' } });
        }
      }
      if (dto.supplementaryCap !== undefined) {
        const data = { supplementaryMaxScore: dto.supplementaryCap };
        await tx.registrationPolicy.upsert({ where: { id: 'default' }, update: data, create: data });
      }
    });
    await this.audit.record({
      userId: actorId,
      action: 'exams.assessment-types.save',
      entityType: 'AssessmentTypes',
      entityId: 'default',
      meta: { types: dto.components.map((c) => `${c.label}:${c.active ? c.weight : 'off'}`).join(', ') },
    });
    return this.list();
  }

  private async listIn(tx: Parameters<Parameters<PrismaService['$transaction']>[0]>[0]) {
    const parts = await components(tx, { all: true });
    const exams = await tx.exam.findMany({
      where: { templateId: { in: parts.map((p) => p.templateId) } },
      select: { templateId: true, _count: { select: { marks: true } } },
    });
    return parts.map((p) => ({
      id: p.templateId,
      key: p.key,
      label: p.label,
      system: p.system,
      active: p.active,
      marks: exams.filter((e) => e.templateId === p.templateId).reduce((n, e) => n + e._count.marks, 0),
    }));
  }
}
