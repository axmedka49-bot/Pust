import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  BulkRubricDto,
  CreateAssignmentDto,
  CreateRubricCriterionDto,
  GradeSubmissionDto,
  SubmitAssignmentDto,
  UpdateAssignmentDto,
  UpdateRubricCriterionDto,
} from './dto/assignments.dto';

export type SubmissionWithScore = Prisma.AssignmentSubmissionGetPayload<{
  include: { studentProfile: { include: { user: { select: { firstName: true; lastName: true } } } }; rubricScores: true };
}>;

@Injectable()
export class AssignmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // ----------------------------------------------------------------- Courses
  async courseRefs() {
    const courses = await this.prisma.course.findMany({ select: { id: true, code: true, title: true }, orderBy: { code: 'asc' } });
    return { data: courses };
  }

  async semesterRefs() {
    const semesters = await this.prisma.semester.findMany({
      select: { id: true, name: true, code: true, isActive: true },
      orderBy: { startDate: 'desc' },
    });
    return { data: semesters };
  }

  // ------------------------------------------------------------- Assignments
  async findAll(query: { page?: number; limit?: number; courseId?: string; semesterId?: string; status?: string; search?: string }) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 25;
    const now = new Date();

    const where: Prisma.AssignmentWhereInput = {
      ...(query.courseId ? { courseId: query.courseId } : {}),
      ...(query.semesterId ? { semesterId: query.semesterId } : {}),
      ...(query.search
        ? { OR: [{ title: { contains: query.search, mode: 'insensitive' } }, { course: { code: { contains: query.search, mode: 'insensitive' } } }] }
        : {}),
    };

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.assignment.count({ where }),
      this.prisma.assignment.findMany({
        where,
        include: {
          course: { select: { id: true, code: true, title: true } },
          semester: { select: { id: true, name: true, code: true } },
          submissions: { select: { status: true, grade: true, submittedAt: true } },
          _count: { select: { rubric: true } },
        },
        orderBy: { dueAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    const decorated = rows.map((a) => ({
      ...a,
      deadlineStatus: this.deadlineStatus(a.dueAt, a.allowLate),
      submittedCount: a.submissions.filter((s) => s.status !== 'NOT_SUBMITTED').length,
      gradedCount: a.submissions.filter((s) => s.status === 'GRADED').length,
      totalStudents: a.submissions.length,
    }));

    return { data: decorated, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async getAssignment(id: string, includeRoster = true) {
    const assignment = await this.prisma.assignment.findUnique({
      where: { id },
      include: {
        course: { select: { id: true, code: true, title: true, credits: true } },
        semester: { select: { id: true, name: true, code: true } },
        rubric: { orderBy: { order: 'asc' } },
        questions: { include: { options: true }, orderBy: { order: 'asc' } },
      },
    });
    if (!assignment) throw new NotFoundException('Assignment not found');

    let roster: SubmissionWithScore[] = [];
    let totalStudents = 0;
    if (includeRoster) {
      roster = await this.prisma.assignmentSubmission.findMany({
        where: { assignmentId: id },
        include: {
          studentProfile: { include: { user: { select: { firstName: true, lastName: true } } } },
          rubricScores: true,
        },
        orderBy: { submittedAt: 'asc' },
      });
      totalStudents = await this.prisma.studentEnrollment.count({ where: { courseId: assignment.courseId } });
    }

    return {
      id: assignment.id,
      title: assignment.title,
      description: assignment.description,
      type: assignment.type,
      questions: assignment.questions.map((q) => ({
        id: q.id,
        prompt: q.prompt,
        points: q.points,
        options: q.options.map((o) => ({ id: o.id, text: o.text, isCorrect: o.isCorrect })),
      })),
      dueAt: assignment.dueAt,
      maxMarks: assignment.maxMarks,
      published: assignment.published,
      allowLate: assignment.allowLate,
      weightPct: assignment.weightPct,
      class: assignment.class,
      semesterId: assignment.semesterId,
      createdAt: assignment.createdAt,
      deadlineStatus: this.deadlineStatus(assignment.dueAt, assignment.allowLate),
      course: assignment.course,
      semester: assignment.semester,
      rubric: assignment.rubric,
      totalStudents,
      roster,
    };
  }

  async createAssignment(dto: CreateAssignmentDto, actorId?: string) {
    const course = await this.prisma.course.findUnique({ where: { id: dto.courseId } });
    if (!course) throw new BadRequestException('Course not found');
    if (dto.semesterId) {
      const semester = await this.prisma.semester.findUnique({ where: { id: dto.semesterId } });
      if (!semester) throw new BadRequestException('Semester not found');
    }
    const type = dto.type === 'MCQ' ? 'MCQ' : 'DIRECT';
    const questions = dto.questions ?? [];
    if (type === 'MCQ' && questions.some((q) => !q.options || q.options.length < 2)) {
      throw new BadRequestException('Every MCQ question needs at least two options');
    }

    const assignment = await this.prisma.assignment.create({
      data: {
        title: dto.title,
        courseId: dto.courseId,
        semesterId: dto.semesterId,
        class: dto.class,
        type,
        description: dto.description,
        dueAt: new Date(dto.dueAt),
        maxMarks: dto.maxMarks ?? 100,
        published: dto.published ?? true,
        allowLate: dto.allowLate ?? false,
        weightPct: dto.weightPct ?? 10,
        ...(questions.length
          ? {
              questions: {
                create: questions.map((q, i) => ({
                  prompt: q.prompt,
                  points: q.points ?? 1,
                  order: i,
                  options: {
                    create: (q.options ?? []).map((o, j) => ({ text: o.text, isCorrect: o.isCorrect ?? false, order: j })),
                  },
                })),
              },
            }
          : {}),
      },
    });

    const assigned = await this.assignedEnrollments(assignment.courseId, assignment.semesterId, assignment.class);
    if (assigned.length) {
      await this.prisma.assignmentSubmission.createMany({
        data: assigned.map((e) => ({ assignmentId: assignment.id, studentProfileId: e.studentProfileId, status: 'NOT_SUBMITTED' })),
        skipDuplicates: true,
      });
    }
    await this.audit.record({ userId: actorId, action: 'assignments.create', entityType: 'Assignment', entityId: assignment.id, meta: { title: assignment.title, type, assigned: assigned.length } });
    return assignment;
  }

  private async assignedEnrollments(courseId: string, semesterId: string | null, classFilter: string | null) {
    const enrollments = await this.prisma.studentEnrollment.findMany({
      where: { courseId, status: 'REGISTERED' },
      select: { studentProfileId: true, semesterId: true, class: true },
    });
    return enrollments.filter(
      (e) =>
        (!semesterId || !e.semesterId || e.semesterId === semesterId) &&
        (!classFilter || !e.class || e.class === classFilter),
    );
  }

  async updateAssignment(id: string, dto: UpdateAssignmentDto, actorId?: string) {
    const assignment = await this.prisma.assignment.findUnique({ where: { id } });
    if (!assignment) throw new NotFoundException('Assignment not found');
    if (dto.courseId) {
      const course = await this.prisma.course.findUnique({ where: { id: dto.courseId } });
      if (!course) throw new BadRequestException('Course not found');
    }
    if (dto.semesterId) {
      const semester = await this.prisma.semester.findUnique({ where: { id: dto.semesterId } });
      if (!semester) throw new BadRequestException('Semester not found');
    }
    const type = dto.type === undefined ? assignment.type : dto.type === 'MCQ' ? 'MCQ' : 'DIRECT';
    const typeChanged = dto.type !== undefined && dto.type !== assignment.type;
    let questionsChanged = false;
    if (dto.questions !== undefined) {
      const existingQ = await this.prisma.assignmentQuestion.findMany({
        where: { assignmentId: id },
        include: { options: { orderBy: { order: 'asc' } } },
        orderBy: { order: 'asc' },
      });
      const norm = (list: { prompt: string; points: number; options: { text: string; isCorrect: boolean }[] }[]) =>
        JSON.stringify(list.map((q) => ({ prompt: q.prompt, points: q.points, options: q.options.map((o) => ({ text: o.text, isCorrect: o.isCorrect })) })));
      questionsChanged =
        norm(existingQ.map((q) => ({ prompt: q.prompt, points: q.points, options: q.options.map((o) => ({ text: o.text, isCorrect: o.isCorrect })) }))) !==
        norm(dto.questions.map((q) => ({ prompt: q.prompt, points: q.points ?? 1, options: (q.options ?? []).map((o) => ({ text: o.text, isCorrect: o.isCorrect ?? false })) })));
    }
    if (typeChanged || questionsChanged) {
      const answered = await this.prisma.assignmentSubmission.count({
        where: { assignmentId: id, status: { not: 'NOT_SUBMITTED' } },
      });
      if (answered > 0) throw new BadRequestException('Cannot change questions or type after students have submitted');
    }
    if (dto.questions !== undefined && dto.questions.some((q) => type === 'MCQ' && (!q.options || q.options.length < 2))) {
      throw new BadRequestException('Every MCQ question needs at least two options');
    }

    const updated = await this.prisma.assignment.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        ...(dto.courseId !== undefined ? { courseId: dto.courseId } : {}),
        ...(dto.semesterId !== undefined ? { semesterId: dto.semesterId } : {}),
        ...(dto.class !== undefined ? { class: dto.class } : {}),
        ...(dto.type !== undefined ? { type } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.dueAt !== undefined ? { dueAt: new Date(dto.dueAt) } : {}),
        ...(dto.maxMarks !== undefined ? { maxMarks: dto.maxMarks } : {}),
        ...(dto.published !== undefined ? { published: dto.published } : {}),
        ...(dto.allowLate !== undefined ? { allowLate: dto.allowLate } : {}),
        ...(dto.weightPct !== undefined ? { weightPct: dto.weightPct } : {}),
      },
    });
    if (dto.questions !== undefined) {
      await this.replaceQuestions(id, dto.questions);
    }
    await this.audit.record({ userId: actorId, action: 'assignments.update', entityType: 'Assignment', entityId: id });
    return updated;
  }

  private async replaceQuestions(
    assignmentId: string,
    questions: { prompt: string; points?: number; options?: { text: string; isCorrect?: boolean }[] }[],
  ) {
    await this.prisma.$transaction([
      this.prisma.assignmentAnswer.deleteMany({ where: { question: { assignmentId } } }),
      this.prisma.assignmentQuestionOption.deleteMany({ where: { question: { assignmentId } } }),
      this.prisma.assignmentQuestion.deleteMany({ where: { assignmentId } }),
    ]);
    for (const [i, q] of questions.entries()) {
      await this.prisma.assignmentQuestion.create({
        data: {
          assignmentId,
          prompt: q.prompt,
          points: q.points ?? 1,
          order: i,
          options: { create: (q.options ?? []).map((o, j) => ({ text: o.text, isCorrect: o.isCorrect ?? false, order: j })) },
        },
      });
    }
  }

  async deleteAssignment(id: string, actorId?: string) {
    const assignment = await this.prisma.assignment.findUnique({ where: { id } });
    if (!assignment) throw new NotFoundException('Assignment not found');
    await this.prisma.assignment.delete({ where: { id } });
    await this.audit.record({ userId: actorId, action: 'assignments.delete', entityType: 'Assignment', entityId: id });
    return { success: true };
  }

  // ---------------------------------------------------------------- Rubrics
  async createRubric(assignmentId: string, dto: CreateRubricCriterionDto, actorId?: string) {
    await this.ensureAssignment(assignmentId);
    const criterion = await this.prisma.rubricCriterion.create({
      data: {
        assignmentId,
        title: dto.title,
        description: dto.description,
        maxScore: dto.maxScore,
        order: dto.order ?? (await this.prisma.rubricCriterion.count({ where: { assignmentId } })),
      },
    });
    await this.audit.record({ userId: actorId, action: 'assignments.rubric-create', entityType: 'RubricCriterion', entityId: criterion.id, meta: { assignmentId } });
    return criterion;
  }

  async updateRubric(id: string, dto: UpdateRubricCriterionDto, actorId?: string) {
    const criterion = await this.prisma.rubricCriterion.findUnique({ where: { id } });
    if (!criterion) throw new NotFoundException('Rubric criterion not found');
    const updated = await this.prisma.rubricCriterion.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.maxScore !== undefined ? { maxScore: dto.maxScore } : {}),
        ...(dto.order !== undefined ? { order: dto.order } : {}),
      },
    });
    await this.audit.record({ userId: actorId, action: 'assignments.rubric-update', entityType: 'RubricCriterion', entityId: id });
    return updated;
  }

  async replaceRubric(assignmentId: string, dto: BulkRubricDto, actorId?: string) {
    await this.ensureAssignment(assignmentId);
    await this.prisma.$transaction([
      this.prisma.rubricScore.deleteMany({ where: { criterion: { assignmentId } } }),
      this.prisma.rubricCriterion.deleteMany({ where: { assignmentId } }),
      this.prisma.rubricCriterion.createMany({
        data: dto.criteria.map((c, i) => ({ assignmentId, title: c.title, description: c.description, maxScore: c.maxScore, order: c.order ?? i })),
      }),
    ]);
    const rubric = await this.prisma.rubricCriterion.findMany({ where: { assignmentId }, orderBy: { order: 'asc' } });
    await this.audit.record({ userId: actorId, action: 'assignments.rubric-replace', entityType: 'RubricCriterion', meta: { assignmentId, count: rubric.length } });
    return { rubric };
  }

  async deleteRubric(id: string, actorId?: string) {
    const criterion = await this.prisma.rubricCriterion.findUnique({ where: { id } });
    if (!criterion) throw new NotFoundException('Rubric criterion not found');
    await this.prisma.rubricCriterion.delete({ where: { id } });
    await this.audit.record({ userId: actorId, action: 'assignments.rubric-delete', entityType: 'RubricCriterion', entityId: id });
    return { success: true };
  }

  // ------------------------------------------------------------ Submissions
  async submissions(assignmentId: string, query: { status?: string }) {
    const assignment = await this.prisma.assignment.findUnique({
      where: { id: assignmentId },
      include: { course: { select: { id: true, code: true, title: true } } },
    });
    if (!assignment) throw new NotFoundException('Assignment not found');

    const submissions = await this.prisma.assignmentSubmission.findMany({
      where: { assignmentId, ...(query.status ? { status: query.status as never } : {}) },
      include: {
        studentProfile: { include: { user: { select: { firstName: true, lastName: true } } } },
        rubricScores: true,
      },
      orderBy: { submittedAt: 'desc' },
    });

    return {
      assignment: { id: assignment.id, title: assignment.title, maxMarks: assignment.maxMarks, dueAt: assignment.dueAt },
      submissions: submissions.map((s) => ({
        ...s,
        isLate: this.isLate(s.submittedAt, assignment.dueAt, assignment.allowLate),
      })),
    };
  }

  async gradeSubmission(assignmentId: string, submissionId: string, dto: GradeSubmissionDto, actorId?: string) {
    const submission = await this.prisma.assignmentSubmission.findUnique({
      where: { id: submissionId },
      include: { assignment: true },
    });
    if (!submission) throw new NotFoundException('Submission not found');
    if (submission.assignmentId !== assignmentId) throw new BadRequestException('Submission does not belong to this assignment');

    const max = submission.assignment.maxMarks;
    const data: Prisma.AssignmentSubmissionUpdateInput = {
      feedback: dto.feedback ?? submission.feedback,
      gradedBy: actorId,
      gradedAt: new Date(),
    };
    if (dto.grade !== undefined) {
      if (dto.grade > max) throw new BadRequestException(`Grade cannot exceed max marks (${max})`);
      data.grade = dto.grade;
      data.status = 'GRADED';
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.assignmentSubmission.update({ where: { id: submissionId }, data });
      if (dto.rubricScores?.length) {
        for (const sc of dto.rubricScores) {
          const criterion = await tx.rubricCriterion.findUnique({ where: { id: sc.criterionId } });
          if (!criterion || criterion.assignmentId !== assignmentId) throw new BadRequestException(`Rubric criterion ${sc.criterionId} invalid for this assignment`);
          if (sc.score > criterion.maxScore) throw new BadRequestException(`Score exceeds max for ${criterion.title}`);
          await tx.rubricScore.upsert({
            where: { submissionId_criterionId: { submissionId, criterionId: sc.criterionId } },
            update: { score: sc.score, comment: sc.comment },
            create: { submissionId, criterionId: sc.criterionId, score: sc.score, comment: sc.comment },
          });
        }
      }
    });

    await this.audit.record({ userId: actorId, action: 'assignments.grade', entityType: 'AssignmentSubmission', entityId: submissionId, meta: { grade: dto.grade, assignmentId } });
    return this.prisma.assignmentSubmission.findUnique({ where: { id: submissionId }, include: { rubricScores: true } });
  }

  async autoGradeFromRubric(assignmentId: string, submissionId: string, actorId?: string) {
    const submission = await this.prisma.assignmentSubmission.findUnique({
      where: { id: submissionId },
      include: { assignment: true, rubricScores: true },
    });
    if (!submission) throw new NotFoundException('Submission not found');
    if (submission.assignmentId !== assignmentId) throw new BadRequestException('Submission does not belong to this assignment');
    if (submission.rubricScores.length === 0) throw new BadRequestException('No rubric scores entered yet');

    const total = submission.rubricScores.reduce((acc, s) => acc + s.score, 0);
    const maxRubric = await this.prisma.rubricCriterion.aggregate({ where: { assignmentId }, _sum: { maxScore: true } });
    const maxTotal = maxRubric._sum.maxScore ?? 1;
    const pct = (total / maxTotal) * 100;
    const grade = Math.min(submission.assignment.maxMarks, Math.round((pct / 100) * submission.assignment.maxMarks));

    const updated = await this.prisma.assignmentSubmission.update({
      where: { id: submissionId },
      data: { grade, status: 'GRADED', gradedBy: actorId, gradedAt: new Date() },
      include: { rubricScores: true },
    });
    await this.audit.record({ userId: actorId, action: 'assignments.auto-grade', entityType: 'AssignmentSubmission', entityId: submissionId, meta: { rubricTotal: total, max: maxTotal, grade } });
    return updated;
  }

  // ----------------------------------------------------------------- Student
  async rosterStatusForStudent(studentProfileId: string) {
    const enrollments = await this.prisma.studentEnrollment.findMany({ where: { studentProfileId }, select: { courseId: true } });
    const courseIds = enrollments.map((e) => e.courseId);

    const assignments = await this.prisma.assignment.findMany({
      where: { courseId: { in: courseIds }, published: true },
      include: {
        course: { select: { id: true, code: true, title: true } },
        rubric: { orderBy: { order: 'asc' } },
        submissions: {
          where: { studentProfileId },
          include: { rubricScores: true },
        },
      },
      orderBy: { dueAt: 'asc' },
    });

    return assignments.map((a) => {
      const submission = a.submissions[0] ?? null;
      const status = submission?.status ?? 'NOT_SUBMITTED';
      const deadlineStatus = this.deadlineStatus(a.dueAt, a.allowLate);
      return {
        id: a.id,
        title: a.title,
        description: a.description,
        dueAt: a.dueAt,
        maxMarks: a.maxMarks,
        published: a.published,
        allowLate: a.allowLate,
        weightPct: a.weightPct,
        course: a.course,
        deadlineStatus,
        status,
        isLate: submission ? this.isLate(submission.submittedAt, a.dueAt, a.allowLate) : false,
        submission,
        rubric: a.rubric,
      };
    });
  }

  async submitForStudent(userIdOrProfileId: string, assignmentId: string, dto: SubmitAssignmentDto, file?: MulterFile) {
    // Called with either a userId (from @CurrentUser) or a direct studentProfileId.
    const profile = await this.prisma.studentProfile.findUnique({ where: { userId: userIdOrProfileId } }).catch(() => null);
    const studentProfileId = profile?.id ?? userIdOrProfileId;

    const assignment = await this.prisma.assignment.findUnique({ where: { id: assignmentId }, include: { course: true } });
    if (!assignment) throw new NotFoundException('Assignment not found');
    if (!assignment.published) throw new BadRequestException('Assignment is not open for submission');

    const enrolled = await this.prisma.studentEnrollment.findFirst({
      where: { studentProfileId, courseId: assignment.courseId, status: { not: 'DROPPED' } },
      orderBy: { enrolledAt: 'desc' },
    });
    if (!enrolled) throw new BadRequestException('You are not enrolled in this course');

    const submittedAt = new Date();
    const late = submittedAt > assignment.dueAt;
    if (late && !assignment.allowLate) throw new BadRequestException('Submission deadline has passed');

    const existing = await this.prisma.assignmentSubmission.findUnique({
      where: { assignmentId_studentProfileId: { assignmentId, studentProfileId } },
    });

    const submission = await this.prisma.assignmentSubmission.upsert({
      where: { assignmentId_studentProfileId: { assignmentId, studentProfileId } },
      update: {
        content: dto.content ?? existing?.content,
        url: file ? `/api/v1/assignments/uploads/stream/${file.filename}` : existing?.url,
        fileName: file ? file.originalname : existing?.fileName,
        mimeType: file ? file.mimetype : existing?.mimeType,
        fileSize: file ? file.size : existing?.fileSize,
        submittedAt,
        status: late ? 'LATE' : 'SUBMITTED',
        attempts: existing ? existing.attempts + 1 : 1,
      },
      create: {
        assignmentId,
        studentProfileId,
        content: dto.content,
        url: file ? `/api/v1/assignments/uploads/stream/${file.filename}` : null,
        fileName: file ? file.originalname : null,
        mimeType: file ? file.mimetype : null,
        fileSize: file ? file.size : null,
        submittedAt,
        status: late ? 'LATE' : 'SUBMITTED',
        attempts: 1,
      },
    });
    return submission;
  }

  // ----------------------------------------------------------------- helpers
  private async ensureAssignment(id: string) {
    const assignment = await this.prisma.assignment.findUnique({ where: { id } });
    if (!assignment) throw new NotFoundException('Assignment not found');
    return assignment;
  }

  deadlineStatus(dueAt: Date, allowLate: boolean): 'OPEN' | 'CLOSED' | 'OVERDUE' {
    const now = new Date();
    if (dueAt > now) return 'OPEN';
    return allowLate ? 'OVERDUE' : 'CLOSED';
  }

  private isLate(submittedAt: Date | null, dueAt: Date, allowLate: boolean): boolean {
    if (!submittedAt) return false;
    return submittedAt > dueAt && allowLate;
  }
}

interface MulterFile {
  originalname: string;
  mimetype: string;
  size: number;
  filename: string;
}