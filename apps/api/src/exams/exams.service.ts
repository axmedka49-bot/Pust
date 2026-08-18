import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ExamStatus, GradeStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  ApproveGradesDto,
  ComputeGradesDto,
  CreateExamDto,
  EnterMarksDto,
  PublishResultsDto,
  UpdateExamDto,
} from './dto/exams.dto';

interface CourseLite {
  id: string;
  code: string;
  title: string;
  credits: number;
}

type PrismaExam = Prisma.ExamGetPayload<{
  include: { course: true; semester: true; _count: { select: { marks: true } } };
}>;

const GRADE_SCALE: { min: number; letter: string; points: number }[] = [
  { min: 85, letter: 'A', points: 4.0 },
  { min: 80, letter: 'A-', points: 3.7 },
  { min: 75, letter: 'B+', points: 3.3 },
  { min: 70, letter: 'B', points: 3.0 },
  { min: 65, letter: 'B-', points: 2.7 },
  { min: 60, letter: 'C+', points: 2.3 },
  { min: 55, letter: 'C', points: 2.0 },
  { min: 50, letter: 'C-', points: 1.7 },
  { min: 45, letter: 'D', points: 1.0 },
  { min: 0, letter: 'F', points: 0.0 },
];

export function gradeFromScore(score: number): { grade: string; points: number } {
  const hit = GRADE_SCALE.find((g) => score >= g.min);
  const entry = hit ?? GRADE_SCALE[GRADE_SCALE.length - 1];
  return { grade: entry.letter, points: entry.points };
}

@Injectable()
export class ExamsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async findExams(query: {
    page?: number;
    limit?: number;
    courseId?: string;
    semesterId?: string;
    type?: string;
    status?: string;
    search?: string;
  }) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 25;
    const where: Prisma.ExamWhereInput = {
      ...(query.courseId ? { courseId: query.courseId } : {}),
      ...(query.semesterId ? { semesterId: query.semesterId } : {}),
      ...(query.type ? { type: query.type as Prisma.EnumExamTypeFilter } : {}),
      ...(query.status ? { status: query.status as ExamStatus } : {}),
      ...(query.search
        ? { OR: [{ title: { contains: query.search, mode: 'insensitive' } }, { course: { code: { contains: query.search, mode: 'insensitive' } } }] }
        : {}),
    };

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.exam.count({ where }),
      this.prisma.exam.findMany({
        where,
        include: { course: { select: { id: true, code: true, title: true } }, semester: { select: { id: true, name: true } } },
        orderBy: [{ type: 'asc' }, { date: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return { data: rows, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async getExam(id: string) {
    const exam = await this.prisma.exam.findUnique({
      where: { id },
      include: { course: true, semester: true, marks: { include: { studentProfile: { include: { user: { select: { firstName: true, lastName: true, id: true } } } } }, orderBy: { createdAt: 'asc' } } },
    });
    if (!exam) throw new NotFoundException('Exam not found');
    return {
      id: exam.id,
      title: exam.title,
      type: exam.type,
      description: exam.description,
      weightPct: exam.weightPct,
      maxMarks: exam.maxMarks,
      date: exam.date,
      status: exam.status,
      course: { id: exam.course.id, code: exam.course.code, title: exam.course.title },
      semester: exam.semester ? { id: exam.semester.id, name: exam.semester.name } : null,
    };
  }

  async createExam(dto: CreateExamDto, actorId?: string) {
    const course = await this.prisma.course.findUnique({ where: { id: dto.courseId } });
    if (!course) throw new BadRequestException('Course not found');

    const exam = await this.prisma.exam.create({
      data: {
        title: dto.title,
        type: dto.type,
        courseId: dto.courseId,
        semesterId: dto.semesterId,
        description: dto.description,
        weightPct: dto.weightPct,
        maxMarks: dto.maxMarks,
        date: dto.date ? new Date(dto.date) : undefined,
        status: dto.status ?? ExamStatus.DRAFT,
        createdBy: actorId,
      },
    });
    await this.audit.record({ userId: actorId, action: 'exams.create', entityType: 'Exam', entityId: exam.id, meta: { title: exam.title, type: exam.type } });
    return exam;
  }

  async updateExam(id: string, dto: UpdateExamDto, actorId?: string) {
    const exam = await this.prisma.exam.findUnique({ where: { id } });
    if (!exam) throw new NotFoundException('Exam not found');

    const updated = await this.prisma.exam.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        ...(dto.type !== undefined ? { type: dto.type } : {}),
        ...(dto.courseId !== undefined ? { courseId: dto.courseId } : {}),
        ...(dto.semesterId !== undefined ? { semesterId: dto.semesterId } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.weightPct !== undefined ? { weightPct: dto.weightPct } : {}),
        ...(dto.maxMarks !== undefined ? { maxMarks: dto.maxMarks } : {}),
        ...(dto.date !== undefined ? { date: dto.date ? new Date(dto.date) : null } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
      },
    });
    await this.audit.record({ userId: actorId, action: 'exams.update', entityType: 'Exam', entityId: id });
    return updated;
  }

  async deleteExam(id: string, actorId?: string) {
    const exam = await this.prisma.exam.findUnique({ where: { id } });
    if (!exam) throw new NotFoundException('Exam not found');
    await this.prisma.exam.delete({ where: { id } });
    await this.audit.record({ userId: actorId, action: 'exams.delete', entityType: 'Exam', entityId: id });
    return { success: true };
  }

  async setExamStatus(id: string, status: ExamStatus, actorId?: string) {
    const exam = await this.prisma.exam.findUnique({ where: { id } });
    if (!exam) throw new NotFoundException('Exam not found');
    const allowed: Record<ExamStatus, ExamStatus[]> = {
      DRAFT: [ExamStatus.SCHEDULED],
      SCHEDULED: [ExamStatus.IN_PROGRESS],
      IN_PROGRESS: [ExamStatus.COMPLETED],
      COMPLETED: [],
    };
    const next = allowed[exam.status];
    if (!next.includes(status)) throw new BadRequestException(`Cannot transition exam from ${exam.status} to ${status}`);
    const updated = await this.prisma.exam.update({ where: { id }, data: { status } });
    await this.audit.record({ userId: actorId, action: 'exams.set-status', entityType: 'Exam', entityId: id, meta: { from: exam.status, to: status } });
    return updated;
  }

  async examRoster(examId: string) {
    const exam = await this.prisma.exam.findUnique({
      where: { id: examId },
      include: { course: { select: { id: true, title: true } } },
    });
    if (!exam) throw new NotFoundException('Exam not found');

    const enrollments = await this.prisma.studentEnrollment.findMany({
      where: { courseId: exam.courseId, status: 'REGISTERED' },
      include: { studentProfile: { include: { user: { select: { firstName: true, lastName: true, id: true } } } } },
      orderBy: { enrolledAt: 'asc' },
    });
    const marks = await this.prisma.examMark.findMany({
      where: { examId },
      select: { studentProfileId: true, score: true, remarks: true },
    });
    const markByStudent = new Map(marks.map((m) => [m.studentProfileId, m]));

    return {
      exam: { id: exam.id, title: exam.title, maxMarks: exam.maxMarks, status: exam.status, course: exam.course.title },
      roster: enrollments.map((e) => ({
        studentProfileId: e.studentProfileId,
        studentId: e.studentProfile.studentId,
        name: `${e.studentProfile.user.firstName} ${e.studentProfile.user.lastName}`,
        enrolledAt: e.enrolledAt,
        mark: markByStudent.get(e.studentProfileId)?.score ?? null,
        remarks: markByStudent.get(e.studentProfileId)?.remarks ?? null,
      })),
    };
  }

  async enterMarks(examId: string, dto: EnterMarksDto, actorId?: string) {
    const exam = await this.prisma.exam.findUnique({ where: { id: examId } });
    if (!exam) throw new NotFoundException('Exam not found');

    const rosterIds = new Set(
      (await this.prisma.studentEnrollment.findMany({ where: { courseId: exam.courseId, status: 'REGISTERED' }, select: { studentProfileId: true } })).map((r) => r.studentProfileId),
    );

let entered = 0;
    for (const m of dto.marks) {
      if (!rosterIds.has(m.studentProfileId)) throw new BadRequestException(`Student ${m.studentProfileId} is not enrolled in ${exam.courseId}`);
      await this.prisma.examMark.upsert({
        where: { examId_studentProfileId: { examId, studentProfileId: m.studentProfileId } },
        update: { score: m.score, remarks: m.remarks, enteredBy: actorId },
        create: { examId, studentProfileId: m.studentProfileId, score: m.score, remarks: m.remarks, enteredBy: actorId },
      });
      entered++;
    }

    if (exam.status === ExamStatus.DRAFT) {
      await this.prisma.exam.update({ where: { id: examId }, data: { status: ExamStatus.IN_PROGRESS } });
    }

    // Mid-term / CAT / attendance marks are released to students immediately;
    // final exams stay under review until the administration releases them.
    const isFinal = exam.type === 'FINAL';
    if (!isFinal && !exam.released) {
      await this.prisma.exam.update({
        where: { id: examId },
        data: { released: true, releasedAt: new Date(), releasedBy: actorId, status: ExamStatus.COMPLETED },
      });
    }
    await this.audit.record({ userId: actorId, action: 'exams.enter-marks', entityType: 'Exam', entityId: examId, meta: { entered, released: !isFinal } });
    return { ok: true, entered, released: !isFinal };
  }

  async gradesDraft(query: { courseId?: string; semesterId?: string; status?: string }) {
    const where: Prisma.AssessmentGradeWhereInput = {
      ...(query.courseId ? { courseId: query.courseId } : {}),
      ...(query.semesterId ? { semesterId: query.semesterId } : {}),
      ...(query.status ? { status: query.status as never } : {}),
    };
    const rows = await this.prisma.assessmentGrade.findMany({
      where,
      include: {
        course: { select: { id: true, code: true, title: true, credits: true } },
        studentProfile: { include: { user: { select: { firstName: true, lastName: true, id: true } } } },
        semester: { select: { id: true, name: true } },
      },
      orderBy: [{ semesterName: 'asc' }, { course: { code: 'asc' } }],
    });
    return rows;
  }

  async computeGrades(dto: ComputeGradesDto, actorId?: string) {
    const exams = await this.prisma.exam.findMany({
      where: { status: ExamStatus.COMPLETED, ...(dto.courseId ? { courseId: dto.courseId } : {}), ...(dto.semesterId ? { semesterId: dto.semesterId } : {}) },
      include: { course: { select: { id: true, credits: true } }, marks: true },
    });
    if (exams.length === 0) throw new BadRequestException('No completed exams found to compute grades');

    const perCourse = new Map<string, { courseId: string; credits: number; exams: { maxMarks: number; weightPct: number | null; type: string; id: string }[] }>();
    for (const e of exams) {
      const bucket = perCourse.get(e.courseId) ?? { courseId: e.courseId, credits: e.course.credits, exams: [] };
      bucket.exams.push({ maxMarks: e.maxMarks, weightPct: e.weightPct ?? 10, type: e.type, id: e.id });
      perCourse.set(e.courseId, bucket);
    }

    const semesterIds = [...new Set(exams.map((e) => e.semesterId).filter(Boolean))] as string[];
    const effectiveSemesterId = dto.semesterId ?? (semesterIds.length === 1 ? semesterIds[0] : null);
    const semester = effectiveSemesterId ? await this.prisma.semester.findUnique({ where: { id: effectiveSemesterId } }) : null;
    const semesterName = semester?.name ?? 'Semester';

    let computed = 0;
    const results: { studentProfileId: string; courseId: string; total: number; grade: string; points: number }[] = [];

    for (const [courseId, bucket] of perCourse) {
      const totalWeight = bucket.exams.reduce((acc, e) => acc + (e.weightPct ?? 0), 0);
      if (totalWeight <= 0) continue;

      const groupMarks = await this.prisma.examMark.findMany({
        where: { examId: { in: bucket.exams.map((e) => e.id) } },
      });

      const byStudent = new Map<string, { weighted: number }>();
      for (const m of groupMarks) {
        const exam = bucket.exams.find((e) => e.id === m.examId);
        if (!exam) continue;
        const contribution = (m.score / exam.maxMarks) * (exam.weightPct ?? 0);
        const cur = byStudent.get(m.studentProfileId) ?? { weighted: 0 };
        cur.weighted += contribution;
        byStudent.set(m.studentProfileId, cur);
      }

      for (const [studentProfileId, { weighted }] of byStudent) {
        const total = Math.round((weighted / totalWeight) * 100);
        const { grade, points } = gradeFromScore(total);
        await this.prisma.assessmentGrade.upsert({
          where: {
            studentProfileId_courseId_semesterId: {
              studentProfileId,
              courseId,
              semesterId: effectiveSemesterId ?? '',
            },
          },
          update: { total, grade, points, status: GradeStatus.DRAFT },
          create: {
            studentProfileId,
            courseId,
            semesterId: effectiveSemesterId,
            semesterName,
            total,
            grade,
            points,
            status: GradeStatus.DRAFT,
          },
        });
        results.push({ studentProfileId, courseId, total, grade, points });
        computed++;
      }
    }

    await this.audit.record({ userId: actorId, action: 'exams.compute-grades', entityType: 'AssessmentGrade', meta: { courseId: dto.courseId, semesterId: dto.semesterId, computed } });
    return { ok: true, computed, grades: results };
  }

  async submitForApproval(dto: ApproveGradesDto, actorId?: string) {
    const where: Prisma.AssessmentGradeWhereInput = dto.gradeIds?.length
      ? { id: { in: dto.gradeIds } }
      : { status: GradeStatus.DRAFT };
    const target = await this.prisma.assessmentGrade.updateMany({
      where,
      data: { status: GradeStatus.PENDING_APPROVAL },
    });
    await this.audit.record({ userId: actorId, action: 'exams.submit-grades', entityType: 'AssessmentGrade', meta: { count: target.count } });
    return { ok: true, updated: target.count };
  }

  async approveGrades(dto: ApproveGradesDto, actorId?: string) {
    const where: Prisma.AssessmentGradeWhereInput = dto.gradeIds?.length
      ? { id: { in: dto.gradeIds } }
      : { status: GradeStatus.PENDING_APPROVAL };
    const target = await this.prisma.assessmentGrade.updateMany({
      where,
      data: { status: GradeStatus.APPROVED, approvedBy: actorId, approvedAt: new Date(), remarks: dto.remarks },
    });
    await this.audit.record({ userId: actorId, action: 'exams.approve-grades', entityType: 'AssessmentGrade', meta: { count: target.count } });
    return { ok: true, updated: target.count };
  }

  async publishResults(dto: PublishResultsDto, actorId?: string) {
    const where = dto.gradeIds?.length ? { id: { in: dto.gradeIds } } : { status: GradeStatus.APPROVED };
    const target = await this.prisma.assessmentGrade.updateMany({
      where,
      data: { status: GradeStatus.PUBLISHED, publishedBy: actorId, publishedAt: new Date() },
    });
    await this.audit.record({ userId: actorId, action: 'exams.publish-results', entityType: 'AssessmentGrade', meta: { count: target.count } });
    return { ok: true, updated: target.count };
  }

// --------------------------------------------------- Final exam review
  async reviewFaculties() {
    return this.prisma.faculty.findMany({
      where: { active: true },
      select: { id: true, code: true, name: true },
      orderBy: { name: 'asc' },
    });
  }

  async reviewPrograms(facultyId: string) {
    return this.prisma.program.findMany({
      where: { department: { facultyId }, active: true },
      select: { id: true, code: true, name: true },
      orderBy: { name: 'asc' },
    });
  }

  async reviewCourses(programId: string) {
    const links = await this.prisma.programCourse.findMany({
      where: { programId },
      include: { course: { select: { id: true, code: true, title: true, credits: true } } },
      orderBy: { course: { code: 'asc' } },
    });
    return links.map((l) => l.course);
  }

  async reviewCourse(courseId: string, programId?: string) {
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true, code: true, title: true, credits: true },
    });
    if (!course) throw new NotFoundException('Course not found');

    const finalExams = await this.prisma.exam.findMany({
      where: { courseId, type: 'FINAL' },
      orderBy: { date: 'asc' },
    });

    const results = [];
    for (const exam of finalExams) {
      const enrollments = await this.prisma.studentEnrollment.findMany({
        where: {
          courseId,
          status: 'REGISTERED',
          ...(programId ? { studentProfile: { programId } } : {}),
        },
        include: { studentProfile: { include: { user: { select: { id: true, firstName: true, lastName: true } } } } },
        orderBy: { enrolledAt: 'asc' },
      });
      const markRows = await this.prisma.examMark.findMany({
        where: { examId: exam.id },
        select: { studentProfileId: true, score: true, remarks: true },
      });
      const markByStudent = new Map(markRows.map((m) => [m.studentProfileId, m]));

      results.push({
        exam: {
          id: exam.id,
          title: exam.title,
          type: exam.type,
          maxMarks: exam.maxMarks,
          weightPct: exam.weightPct,
          date: exam.date,
          status: exam.status,
          released: exam.released,
          releasedAt: exam.releasedAt,
        },
        roster: enrollments.map((e) => ({
          studentProfileId: e.studentProfileId,
          studentId: e.studentProfile.studentId,
          name: `${e.studentProfile.user.firstName} ${e.studentProfile.user.lastName}`,
          score: markByStudent.get(e.studentProfileId)?.score ?? null,
          remarks: markByStudent.get(e.studentProfileId)?.remarks ?? null,
        })),
      });
    }

    return { course, exams: results };
  }

  async releaseFinalExam(examId: string, actorId?: string) {
    const exam = await this.prisma.exam.findUnique({ where: { id: examId } });
    if (!exam) throw new NotFoundException('Exam not found');
    if (exam.type !== 'FINAL') {
      throw new BadRequestException('Only final exams are released through review');
    }
    const updated = await this.prisma.exam.update({
      where: { id: examId },
      data: { released: true, releasedAt: new Date(), releasedBy: actorId, status: ExamStatus.COMPLETED },
    });
    await this.audit.record({ userId: actorId, action: 'exams.release-finals', entityType: 'Exam', entityId: examId, meta: { courseId: exam.courseId } });
    return updated;
  }

  async studentResults(studentProfileId: string) {
    const rows = await this.prisma.assessmentGrade.findMany({
      where: { studentProfileId, status: GradeStatus.PUBLISHED },
      include: { course: { select: { id: true, code: true, title: true, credits: true } }, semester: { select: { id: true, name: true } } },
      orderBy: { semesterName: 'asc' },
    });
    return rows;
  }

  async computeGpa(studentProfileId: string, semesterId?: string) {
    const where: Prisma.AssessmentGradeWhereInput = { studentProfileId, status: GradeStatus.PUBLISHED, ...(semesterId ? { semesterId } : {}) };
    const rows = await this.prisma.assessmentGrade.findMany({ where, include: { course: { select: { credits: true } } } });
    const totalCredits = rows.reduce((acc, r) => acc + r.course.credits, 0);
    const totalPoints = rows.reduce((acc, r) => acc + r.points * r.course.credits, 0);
    return {
      studentProfileId,
      semesterId: semesterId ?? null,
      gradeCount: rows.length,
      creditsEarned: totalCredits,
      totalPoints,
      gpa: totalCredits > 0 ? Math.round((totalPoints / totalCredits) * 100) / 100 : 0,
    };
  }

  async computeAssessmentSnapshot(studentProfileId: string) {
    const profile = await this.prisma.studentProfile.findUnique({
      where: { id: studentProfileId },
      include: { user: { select: { firstName: true, lastName: true } } },
    });
    if (!profile) throw new NotFoundException('Student profile not found');

    const rows = await this.prisma.assessmentGrade.findMany({
      where: { studentProfileId, status: GradeStatus.PUBLISHED },
      include: { course: { select: { id: true, code: true, title: true, credits: true } }, semester: { select: { id: true, name: true } } },
      orderBy: { semesterName: 'asc' },
    });

    const bySemester = new Map<string, { semesterId: string | null; name: string; rows: typeof rows }>();
    for (const r of rows) {
      const key = r.semesterId ?? 'unspecified';
      const bucket = bySemester.get(key) ?? { semesterId: r.semesterId, name: r.semesterName ?? 'Semester', rows: [] as typeof rows };
      bucket.rows.push(r);
      bySemester.set(key, bucket);
    }

    const semesters = [...bySemester.values()]
      .map((s) => {
        const credits = s.rows.reduce((a, r) => a + r.course.credits, 0);
        const points = s.rows.reduce((a, r) => a + r.points * r.course.credits, 0);
        return {
          semesterId: s.semesterId,
          name: s.name,
          courses: s.rows,
          creditsEarned: credits,
          gpa: credits > 0 ? Math.round((points / credits) * 100) / 100 : 0,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));

    const totalCredits = semesters.reduce((a, s) => a + s.creditsEarned, 0);
    const totalPoints = semesters.reduce((a, s) => a + (s.gpa * s.creditsEarned), 0);
    const cgpa = totalCredits > 0 ? Math.round((totalPoints / totalCredits) * 100) / 100 : 0;

    const standing = this.academicStanding(cgpa);

    return {
      student: { id: profile.id, studentId: profile.studentId, name: `${profile.user.firstName} ${profile.user.lastName}` },
      cgpa,
      academicStanding: standing,
      gradedCourses: rows.length,
      totalCreditsEarned: totalCredits,
      semesters,
    };
  }

  async graduationEligibility(studentProfileId: string) {
    const snapshot = await this.computeAssessmentSnapshot(studentProfileId);
    const program = await this.prisma.studentProfile.findUnique({
      where: { id: studentProfileId },
      select: { programId: true },
    });

    let requirementTotal = 0;
    let tookCredit = 0;
    let requiredTaken = 0;
    if (program?.programId) {
      const pc = await this.prisma.programCourse.findMany({ where: { programId: program.programId } });
      const courseIds = pc.map((c) => c.courseId);
      const taken = await this.prisma.assessmentGrade.count({ where: { studentProfileId, courseId: { in: courseIds }, status: GradeStatus.PUBLISHED } });
      requirementTotal = pc.length;
      requiredTaken = taken;
      const creditsSum = await this.prisma.course.aggregate({ where: { id: { in: courseIds } }, _sum: { credits: true } });
      const takenCourseRows = await this.prisma.course.findMany({ where: { id: { in: courseIds }, grades: { some: { studentProfileId, status: GradeStatus.PUBLISHED } } } });
      tookCredit = takenCourseRows.reduce((a, c) => a + c.credits, 0);
    }

    return {
      ...snapshot,
      programme: program?.programId ?? null,
      courseRequirements: {
        total: requirementTotal,
        completed: requiredTaken,
        creditCount: tookCredit,
        fromRequirementCredits: requirementTotal > 0 ? Math.round((requiredTaken / requirementTotal) * 100) : 0,
      },
      eligible: this.isEligible(snapshot.cgpa, requirementTotal, requiredTaken),
    };
  }

  private isEligible(cgpa: number, requirementTotal: number, requiredTaken: number) {
    const minCreditLoad = 30;
    const creditTaken = requiredTaken * 3;
    return cgpa >= 2.0 && creditTaken >= minCreditLoad && requiredTaken >= Math.min(requirementTotal || Infinity, 8);
  }

  private academicStanding(cgpa: number) {
    if (cgpa >= 3.5) return { key: 'GOOD', label: 'Good Standing', color: 'green' };
    if (cgpa >= 2.0) return { key: 'SATISFACTORY', label: 'Satisfactory', color: 'blue' };
    if (cgpa >= 1.5) return { key: 'PROBATION', label: 'Academic Probation', color: 'amber' };
    return { key: 'WARNING', label: 'Academic Warning', color: 'red' };
  }
}
