import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

const brief = { select: { id: true, code: true, title: true, credits: true, type: true } } as const;

/** Study plans and the relations between courses. */
@Injectable()
export class CurriculumService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async detail(id: string) {
    const curriculum = await this.prisma.programCurriculum.findUnique({
      where: { id },
      include: {
        program: true,
        effectiveYear: { select: { name: true } },
        batches: { select: { id: true, code: true, name: true }, orderBy: { name: 'asc' } },
        courses: {
          orderBy: [{ semesterNumber: 'asc' }, { position: 'asc' }],
          include: {
            course: { select: { ...brief.select, prerequisites: { include: { prerequisite: brief } } } },
          },
        },
      },
    });
    if (!curriculum) throw new NotFoundException('Curriculum not found');
    const { program, courses } = curriculum;
    return {
      ...curriculum,
      semestersPerYear: Math.max(Math.ceil(program.totalSemesters / Math.max(program.durationYears, 1)), 1),
      totalCredits: courses.reduce((n, e) => n + e.course.credits, 0),
      compulsoryCredits: courses.reduce((n, e) => n + (e.required ? e.course.credits : 0), 0),
      courses: courses.map(({ course, ...entry }) => {
        const { prerequisites, ...rest } = course;
        return { ...entry, course: rest, prerequisites: prerequisites.map((p) => p.prerequisite.code) };
      }),
    };
  }

  async addCourse(id: string, courseId: string, semesterNumber: number, required: boolean, actorId: string) {
    const curriculum = await this.draft(id);
    this.checkSemester(semesterNumber, curriculum.program.totalSemesters);
    const course = await this.prisma.course.findUnique({ where: { id: courseId } });
    if (!course || !course.active) throw new BadRequestException('Course not found or inactive');
    const exists = await this.prisma.curriculumCourse.findUnique({
      where: { curriculumId_courseId: { curriculumId: id, courseId } },
    });
    if (exists) {
      throw new BadRequestException(`${course.code} is already in semester ${exists.semesterNumber}`);
    }
    const entry = await this.prisma.curriculumCourse.create({
      data: { curriculumId: id, courseId, semesterNumber, required, position: await this.nextPosition(id, semesterNumber) },
    });
    await this.trace('curriculum.course.add', id, actorId, { courseId, semesterNumber });
    return entry;
  }

  async updateCourse(
    id: string,
    entryId: string,
    change: { semesterNumber?: number; required?: boolean },
    actorId: string,
  ) {
    const curriculum = await this.draft(id);
    const entry = await this.entry(id, entryId);
    const data: Prisma.CurriculumCourseUpdateInput = { required: change.required };
    if (change.semesterNumber !== undefined && change.semesterNumber !== entry.semesterNumber) {
      this.checkSemester(change.semesterNumber, curriculum.program.totalSemesters);
      data.semesterNumber = change.semesterNumber;
      data.position = await this.nextPosition(id, change.semesterNumber);
    }
    const updated = await this.prisma.curriculumCourse.update({ where: { id: entryId }, data });
    await this.trace('curriculum.course.update', id, actorId, { entryId, ...change });
    return updated;
  }

  async removeCourse(id: string, entryId: string, actorId: string) {
    await this.draft(id);
    const entry = await this.entry(id, entryId);
    await this.prisma.curriculumCourse.delete({ where: { id: entryId } });
    await this.trace('curriculum.course.remove', id, actorId, { courseId: entry.courseId });
    return { removed: true };
  }

  async reorder(id: string, semesterNumber: number, entryIds: string[], actorId: string) {
    await this.draft(id);
    const current = await this.prisma.curriculumCourse.findMany({ where: { curriculumId: id, semesterNumber } });
    const known = new Set(current.map((e) => e.id));
    if (entryIds.length !== known.size || !entryIds.every((e) => known.has(e))) {
      throw new BadRequestException('The order must list every course of the semester exactly once');
    }
    await this.prisma.$transaction(
      entryIds.map((entryId, position) =>
        this.prisma.curriculumCourse.update({ where: { id: entryId }, data: { position } }),
      ),
    );
    await this.trace('curriculum.reorder', id, actorId, { semesterNumber });
    return { ordered: entryIds.length };
  }

  async publish(id: string, actorId: string) {
    const curriculum = await this.draft(id);
    const entries = await this.prisma.curriculumCourse.findMany({
      where: { curriculumId: id },
      include: {
        course: {
          include: {
            prerequisites: { include: { prerequisite: { include: { equivalences: true, equivalentOf: true } } } },
          },
        },
      },
    });
    if (!entries.length) throw new BadRequestException('Add courses before publishing');

    const placed = new Map(entries.map((e) => [e.courseId, e.semesterNumber]));
    const problems: string[] = [];
    for (const entry of entries) {
      if (entry.semesterNumber > curriculum.program.totalSemesters) {
        problems.push(`${entry.course.code} is beyond the program's last semester`);
      }
      for (const { prerequisite: p } of entry.course.prerequisites) {
        // An equivalent course satisfies the prerequisite too.
        const accepted = [p.id, ...p.equivalences.map((x) => x.equivalentId), ...p.equivalentOf.map((x) => x.courseId)];
        const met = accepted.some((courseId) => (placed.get(courseId) ?? Infinity) < entry.semesterNumber);
        if (!met) problems.push(`${entry.course.code} needs ${p.code} in an earlier semester`);
      }
    }
    if (problems.length) throw new BadRequestException(problems.join('; '));

    const published = await this.prisma.programCurriculum.update({
      where: { id },
      data: { status: 'PUBLISHED', publishedAt: new Date(), publishedBy: actorId },
    });
    await this.trace('curriculum.publish', id, actorId);
    return published;
  }

  /** Returns a published version to draft, for fixing a mistake before anyone is given it. */
  async unpublish(id: string, actorId: string) {
    // One statement, so a batch or student cannot be given the version in between.
    const { count } = await this.prisma.programCurriculum.updateMany({
      where: { id, status: 'PUBLISHED', batches: { none: {} }, students: { none: {} } },
      data: { status: 'DRAFT', publishedAt: null, publishedBy: null },
    });
    if (!count) {
      const curriculum = await this.find(id);
      throw new BadRequestException(
        curriculum.status !== 'PUBLISHED'
          ? 'Only a published curriculum can be unpublished'
          : 'Batches or students already follow this version. Create a new version instead',
      );
    }
    await this.trace('curriculum.unpublish', id, actorId);
    return this.find(id);
  }

  async archive(id: string, actorId: string) {
    const curriculum = await this.find(id);
    if (curriculum.status !== 'PUBLISHED') {
      throw new BadRequestException('Only a published curriculum can be archived');
    }
    const archived = await this.prisma.programCurriculum.update({ where: { id }, data: { status: 'ARCHIVED' } });
    await this.trace('curriculum.archive', id, actorId);
    return archived;
  }

  /** Copies any version into a new draft, leaving the original untouched. */
  async clone(id: string, name: string, actorId: string) {
    const source = await this.prisma.programCurriculum.findUnique({ where: { id }, include: { courses: true } });
    if (!source) throw new NotFoundException('Curriculum not found');
    const label = name.trim();
    if (!label) throw new BadRequestException('Give the new version a name');
    const taken = await this.prisma.programCurriculum.findUnique({
      where: { programId_name: { programId: source.programId, name: label } },
    });
    if (taken) throw new BadRequestException(`This program already has a curriculum named ${label}`);

    const copy = await this.prisma.programCurriculum.create({
      data: {
        programId: source.programId,
        name: label,
        notes: source.notes,
        courses: {
          create: source.courses.map(({ courseId, semesterNumber, position, required }) => ({
            courseId,
            semesterNumber,
            position,
            required,
          })),
        },
      },
    });
    await this.trace('curriculum.clone', copy.id, actorId, { from: id });
    return copy;
  }

  // ------------------------------------------------------------ course relations

  async course(id: string) {
    const course = await this.prisma.course.findUnique({
      where: { id },
      include: {
        departmentInfo: { select: { name: true } },
        courseCategory: { select: { name: true } },
        prerequisites: { include: { prerequisite: brief } },
        requiredBy: { include: { course: brief } },
        equivalences: { include: { equivalent: brief } },
        equivalentOf: { include: { course: brief } },
        curriculumEntries: {
          include: { curriculum: { include: { program: { select: { code: true } } } } },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!course) throw new NotFoundException('Course not found');
    const { prerequisites, requiredBy, equivalences, equivalentOf, curriculumEntries, ...rest } = course;
    return {
      ...rest,
      prerequisites: prerequisites.map((p) => p.prerequisite),
      requiredBy: requiredBy.map((p) => p.course),
      equivalents: [
        ...equivalences.map((e) => ({ ...e.equivalent, note: e.note })),
        ...equivalentOf.map((e) => ({ ...e.course, note: e.note })),
      ],
      curricula: curriculumEntries.map((e) => ({
        id: e.curriculum.id,
        name: e.curriculum.name,
        program: e.curriculum.program.code,
        status: e.curriculum.status,
        semesterNumber: e.semesterNumber,
        required: e.required,
      })),
    };
  }

  async addPrerequisite(courseId: string, prerequisiteId: string, actorId: string) {
    await this.pair(courseId, prerequisiteId);
    if (await this.requires(prerequisiteId, courseId)) {
      throw new BadRequestException('That would make the courses require each other');
    }
    const key = { courseId_prerequisiteId: { courseId, prerequisiteId } };
    if (await this.prisma.coursePrerequisite.findUnique({ where: key })) {
      throw new BadRequestException('Already a prerequisite');
    }
    await this.prisma.coursePrerequisite.create({ data: { courseId, prerequisiteId } });
    await this.trace('course.prerequisite.add', courseId, actorId, { prerequisiteId });
    return { added: true };
  }

  async removePrerequisite(courseId: string, prerequisiteId: string, actorId: string) {
    const { count } = await this.prisma.coursePrerequisite.deleteMany({ where: { courseId, prerequisiteId } });
    if (!count) throw new NotFoundException('Prerequisite not found');
    await this.trace('course.prerequisite.remove', courseId, actorId, { prerequisiteId });
    return { removed: true };
  }

  async addEquivalent(courseId: string, otherId: string, note: string | undefined, actorId: string) {
    await this.pair(courseId, otherId);
    if (await this.prisma.courseEquivalency.findFirst({ where: this.either(courseId, otherId) })) {
      throw new BadRequestException('Already recorded as equivalent');
    }
    await this.prisma.courseEquivalency.create({ data: { courseId, equivalentId: otherId, note } });
    await this.trace('course.equivalency.add', courseId, actorId, { equivalentId: otherId });
    return { added: true };
  }

  async removeEquivalent(courseId: string, otherId: string, actorId: string) {
    const { count } = await this.prisma.courseEquivalency.deleteMany({ where: this.either(courseId, otherId) });
    if (!count) throw new NotFoundException('Equivalency not found');
    await this.trace('course.equivalency.remove', courseId, actorId, { equivalentId: otherId });
    return { removed: true };
  }

  // ------------------------------------------------------------ helpers

  private either(a: string, b: string): Prisma.CourseEquivalencyWhereInput {
    return { OR: [{ courseId: a, equivalentId: b }, { courseId: b, equivalentId: a }] };
  }

  /** Whether `from` depends on `target`, directly or through other prerequisites. */
  private async requires(from: string, target: string) {
    const seen = new Set<string>();
    let frontier = [from];
    while (frontier.length) {
      if (frontier.includes(target)) return true;
      frontier.forEach((id) => seen.add(id));
      const next = await this.prisma.coursePrerequisite.findMany({ where: { courseId: { in: frontier } } });
      frontier = next.map((n) => n.prerequisiteId).filter((id) => !seen.has(id));
    }
    return false;
  }

  private async pair(a: string, b: string) {
    if (a === b) throw new BadRequestException('Choose a different course');
    if ((await this.prisma.course.count({ where: { id: { in: [a, b] } } })) !== 2) {
      throw new NotFoundException('Course not found');
    }
  }

  private async find(id: string) {
    const curriculum = await this.prisma.programCurriculum.findUnique({ where: { id }, include: { program: true } });
    if (!curriculum) throw new NotFoundException('Curriculum not found');
    return curriculum;
  }

  private async draft(id: string) {
    const curriculum = await this.find(id);
    if (curriculum.status !== 'DRAFT') {
      throw new BadRequestException('Only a draft curriculum can be changed. Create a new version instead');
    }
    return curriculum;
  }

  private async entry(curriculumId: string, entryId: string) {
    const entry = await this.prisma.curriculumCourse.findUnique({ where: { id: entryId } });
    if (!entry || entry.curriculumId !== curriculumId) throw new NotFoundException('Curriculum course not found');
    return entry;
  }

  private checkSemester(semesterNumber: number, last: number) {
    if (semesterNumber > last) throw new BadRequestException(`This program has ${last} semesters`);
  }

  private async nextPosition(curriculumId: string, semesterNumber: number) {
    const last = await this.prisma.curriculumCourse.aggregate({
      where: { curriculumId, semesterNumber },
      _max: { position: true },
    });
    return (last._max.position ?? -1) + 1;
  }

  private async trace(action: string, entityId: string, userId: string, meta?: Prisma.InputJsonObject) {
    await this.audit.record({
      userId,
      action: `academic.${action}`,
      entityType: action.startsWith('course.') ? 'Course' : 'Curriculum',
      entityId,
      meta,
    });
  }
}
