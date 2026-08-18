import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateExamTemplateDto, UpdateExamTemplateDto } from './dto/exam-template.dto';

@Injectable()
export class ExamTemplatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list() {
    const rows = await this.prisma.examTemplate.findMany({ orderBy: [{ active: 'desc' }, { label: 'asc' }] });
    const used = await this.prisma.exam.groupBy({ by: ['templateId'], _count: { _all: true } });
    const usedBy = new Map(used.map((u) => [u.templateId, u._count._all]));
    return {
      data: rows.map((r) => ({
        id: r.id,
        type: r.type,
        label: r.label,
        description: r.description,
        maxMarks: r.maxMarks,
        weightPct: r.weightPct,
        active: r.active,
        examsCount: usedBy.get(r.id) ?? 0,
      })),
    };
  }

  async create(dto: CreateExamTemplateDto, actorId?: string) {
    const existing = await this.prisma.examTemplate.findUnique({ where: { type: dto.type } });
    if (existing) {
      return { ok: false, message: 'A template for this exam type already exists. Edit it instead of creating a duplicate.' };
    }
    const row = await this.prisma.examTemplate.create({
      data: {
        type: dto.type,
        label: dto.label,
        description: dto.description,
        maxMarks: dto.maxMarks,
        weightPct: dto.weightPct ?? 0,
        active: dto.active ?? true,
      },
    });
    await this.audit.record({ userId: actorId, action: 'exams.template-create', entityType: 'ExamTemplate', entityId: row.id, meta: { type: row.type, maxMarks: row.maxMarks } });
    return row;
  }

  async update(id: string, dto: UpdateExamTemplateDto, actorId?: string) {
    const row = await this.prisma.examTemplate.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Exam template not found');
    const updatedMax = dto.maxMarks ?? row.maxMarks;
    const updated = await this.prisma.examTemplate.update({
      where: { id },
      data: {
        ...(dto.label !== undefined ? { label: dto.label } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.maxMarks !== undefined ? { maxMarks: dto.maxMarks } : {}),
        ...(dto.weightPct !== undefined ? { weightPct: dto.weightPct } : {}),
        ...(dto.active !== undefined ? { active: dto.active } : {}),
      },
    });
    if (updatedMax !== row.maxMarks) {
      await this.prisma.exam.updateMany({ where: { templateId: id }, data: { maxMarks: updatedMax } });
    }
    await this.audit.record({ userId: actorId, action: 'exams.template-update', entityType: 'ExamTemplate', entityId: id, meta: { type: row.type, maxMarks: updatedMax } });
    return updated;
  }

  async deactivate(id: string, actorId?: string) {
    const row = await this.prisma.examTemplate.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Exam template not found');
    const updated = await this.prisma.examTemplate.update({ where: { id }, data: { active: false } });
    await this.audit.record({ userId: actorId, action: 'exams.template-deactivate', entityType: 'ExamTemplate', entityId: id, meta: { type: row.type } });
    return updated;
  }
}