import { Prisma } from '@prisma/client';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { FinanceService } from '../finance/finance.service';
import { ClearanceService } from '../finance/clearance.service';
import { StudentStandingService } from './student-standing.service';

interface AssignmentFile {
  originalname: string;
  mimetype: string;
  size: number;
  filename: string;
}
import { bestAttempts, earnedCredits, gpa, publishedResults } from '../academics/results.util';

import { transcriptPdf } from '../academics/transcript';

/** Students only see courses they are enrolled in for the running (ACTIVE) semester. */
const CURRENT_ENROLLMENT: Prisma.StudentEnrollmentWhereInput = { semesterRef: { status: 'ACTIVE' } };

@Injectable()
export class StudentPortalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly finance: FinanceService,
    private readonly clearance: ClearanceService,
    private readonly standing: StudentStandingService,
  ) {}

  private async profileFor(userId: string) {
    const profile = await this.prisma.studentProfile.findUnique({
      where: { userId },
      include: { user: true, campus: true },
    });
    if (!profile) throw new NotFoundException('Student profile not found for this account');
    return profile;
  }

  /** The signed-in student's own details, for their dashboard. */
  async profile(userId: string) {
    const p = await this.profileFor(userId);
    const [standing, semesters, held, program] = await Promise.all([
      this.standing.standingMap([p.id]),
      this.standing.currentSemesterMap([p.id]),
      this.withheld(p.id),
      p.programId
        ? this.prisma.program.findUnique({ where: { id: p.programId }, select: { department: { select: { name: true } } } })
        : null,
    ]);
    return {
      studentId: p.studentId,
      status: p.status,
      user: { firstName: p.user.firstName, lastName: p.user.lastName, email: p.user.email },
      program: p.program,
      department: p.department ?? program?.department.name ?? null,
      campus: p.campus ? { name: p.campus.name } : null,
      yearOfStudy: standing.get(p.id)?.year ?? null,
      currentSemester: semesters.get(p.id) ?? null,
      // Held with the rest of the results while fees are outstanding.
      currentGpa: held ? null : p.currentGpa,
    };
  }

  async courses(userId: string) {
    const profile = await this.profileFor(userId);
    const enrollments = await this.prisma.studentEnrollment.findMany({
      where: { studentProfileId: profile.id, status: { not: 'DROPPED' }, ...CURRENT_ENROLLMENT },
      include: {
        course: {
          include: {
            departmentInfo: { select: { name: true } },
            courseAssignments: {
              // Never name the lecturer of a class the student is not in.
              where: { OR: [{ sectionId: null }, { section: { members: { some: { studentProfileId: profile.id } } } }] },
              include: { lecturer: { select: { firstName: true, lastName: true } } },
              orderBy: { semester: { startDate: 'desc' } },
            },
          },
        },
      },
      orderBy: [{ course: { code: 'asc' } }, { enrolledAt: 'desc' }],
    });
    // A repeated course has one row per attempt; list it once, as its latest.
    const latest = enrollments.filter((e, i) => e.courseId !== enrollments[i - 1]?.courseId);
    return {
      studentId: profile.studentId,
      courses: latest.map(({ course, semesterId }) => {
        const { courseAssignments, departmentInfo, ...rest } = course;
        const thisSemester = courseAssignments.filter((a) => a.semesterId === semesterId);
        const assigned =
          thisSemester.find((a) => a.sectionId) ?? thisSemester[0] ?? courseAssignments[0];
        return {
          ...rest,
          department: departmentInfo?.name ?? course.department,
          lecturer: assigned ? `${assigned.lecturer.firstName} ${assigned.lecturer.lastName}` : null,
        };
      }),
    };
  }

  async attendance(userId: string) {
    const profile = await this.profileFor(userId);
    // Only the running semester: its courses, from the day it started.
    const current = await this.prisma.studentEnrollment.findMany({
      where: { studentProfileId: profile.id, status: { not: 'DROPPED' }, ...CURRENT_ENROLLMENT },
      select: { courseId: true, semesterRef: { select: { startDate: true } } },
    });
    const since = current.reduce<Date | null>(
      (min, e) => (e.semesterRef && (!min || e.semesterRef.startDate < min) ? e.semesterRef.startDate : min),
      null,
    );
    const records = await this.prisma.attendanceRecord.findMany({
      where: {
        studentProfileId: profile.id,
        courseId: { in: current.map((e) => e.courseId) },
        ...(since ? { date: { gte: since } } : {}),
      },
      include: { course: true },
      orderBy: { date: 'desc' },
    });
    const byCourse = new Map<
      string,
      { courseId: string; code: string; title: string; total: number; present: number; late: number; absent: number; excused: number }
    >();
    for (const r of records) {
      const key = r.courseId;
      const entry = byCourse.get(key) ?? {
        courseId: r.courseId,
        code: r.course.code,
        title: r.course.title,
        total: 0,
        present: 0,
        late: 0,
        absent: 0,
        excused: 0,
      };
      entry.total += 1;
      if (r.status === 'PRESENT') entry.present += 1;
      else if (r.status === 'LATE') entry.late += 1;
      else if (r.status === 'ABSENT') entry.absent += 1;
      else entry.excused += 1;
      byCourse.set(key, entry);
    }
    const summaries = [...byCourse.values()].map((s) => ({
      ...s,
      attendanceRate: s.total ? Math.round(((s.present + s.late) / s.total) * 100) : 100,
    }));
    return { studentId: profile.studentId, records, summaries };
  }

  async assignments(userId: string) {
    const profile = await this.profileFor(userId);
    const enrollments = await this.prisma.studentEnrollment.findMany({
      where: { studentProfileId: profile.id, status: { not: 'DROPPED' }, ...CURRENT_ENROLLMENT },
      include: { course: true },
    });
    const courseIds = enrollments.map((e) => e.courseId);
    const assignments = await this.prisma.assignment.findMany({
      where: { courseId: { in: courseIds }, published: true },
      include: {
        course: true,
        rubric: { orderBy: { order: 'asc' } },
        submissions: { where: { studentProfileId: profile.id }, include: { rubricScores: true } },
      },
      orderBy: { dueAt: 'asc' },
    });
    const classes = await this.classesOf(profile.id);
    const visible = assignments.filter((a) => this.isVisibleToStudent(a, enrollments, classes));
    return {
      studentId: profile.studentId,
      assignments: visible.map((a) => ({
        id: a.id,
        title: a.title,
        description: a.description,
        type: a.type,
        dueAt: a.dueAt,
        maxMarks: a.maxMarks,
        allowLate: a.allowLate,
        weightPct: a.weightPct,
        class: a.class,
        createdAt: a.createdAt,
        deadlineStatus: this.deadlineStatus(a.dueAt, a.allowLate),
        course: { id: a.course.id, code: a.course.code, title: a.course.title },
        rubric: a.rubric,
        submission: a.submissions[0] ?? null,
      })),
    };
  }

  async assignmentDetail(userId: string, assignmentId: string) {
    const profile = await this.profileFor(userId);
    const enrollments = await this.prisma.studentEnrollment.findMany({
      where: { studentProfileId: profile.id, status: { not: 'DROPPED' }, ...CURRENT_ENROLLMENT },
      select: { courseId: true, class: true, semesterId: true },
    });
    const assignment = await this.prisma.assignment.findUnique({
      where: { id: assignmentId },
      include: {
        course: true,
        questions: { include: { options: { orderBy: { order: 'asc' } } }, orderBy: { order: 'asc' } },
      },
    });
    if (!assignment) throw new NotFoundException('Assignment not found');
    if (!assignment.published) throw new ForbiddenException('This assignment is not open');
    if (!this.isVisibleToStudent(assignment, enrollments, await this.classesOf(profile.id))) {
      throw new ForbiddenException('This assignment is not assigned to you');
    }

    const submission = await this.prisma.assignmentSubmission.findUnique({
      where: { assignmentId_studentProfileId: { assignmentId, studentProfileId: profile.id } },
      include: { answers: { include: { option: true } } },
    });

    return {
      id: assignment.id,
      title: assignment.title,
      description: assignment.description,
      type: assignment.type,
      dueAt: assignment.dueAt,
      maxMarks: assignment.maxMarks,
      allowLate: assignment.allowLate,
      weightPct: assignment.weightPct,
      class: assignment.class,
      deadlineStatus: this.deadlineStatus(assignment.dueAt, assignment.allowLate),
      course: { id: assignment.course.id, code: assignment.course.code, title: assignment.course.title },
      // Option correctness is intentionally hidden from students.
      questions: assignment.questions.map((q) => ({
        id: q.id,
        prompt: q.prompt,
        points: q.points,
        options: q.options.map((o) => ({ id: o.id, text: o.text })),
      })),
      submission: submission
        ? {
            id: submission.id,
            status: submission.status,
            grade: submission.grade,
            feedback: submission.feedback,
            submittedAt: submission.submittedAt,
            content: submission.content,
            url: submission.url,
            fileName: submission.fileName,
            attempts: submission.attempts,
            reopenedAt: submission.reopenedAt,
            answers: (submission.answers ?? []).map((a) => ({
              questionId: a.questionId,
              optionId: a.optionId,
              optionText: a.option?.text ?? null,
              textAnswer: a.textAnswer,
              isCorrect: a.isCorrect,
            })),
          }
        : null,
    };
  }

  async submitAssignment(userId: string, assignmentId: string, content: string, file?: AssignmentFile, answersJson?: string) {
    const profile = await this.profileFor(userId);
    const assignment = await this.prisma.assignment.findUnique({
      where: { id: assignmentId },
      include: { questions: { include: { options: true }, orderBy: { order: 'asc' } } },
    });
    if (!assignment) throw new NotFoundException('Assignment not found');

    const enrolled = await this.prisma.studentEnrollment.findFirst({
      where: { studentProfileId: profile.id, courseId: assignment.courseId, status: { not: 'DROPPED' }, ...CURRENT_ENROLLMENT },
      orderBy: { enrolledAt: 'desc' },
    });
    if (!enrolled) throw new NotFoundException('Not enrolled in this course this semester');
    const classes = await this.classesOf(profile.id);
    const otherClass = assignment.sectionIds.length
      ? !assignment.sectionIds.some((id) => classes.includes(id))
      : Boolean(assignment.class && enrolled.class && assignment.class !== enrolled.class);
    if (otherClass) {
      throw new ForbiddenException('This assignment is restricted to your class');
    }
    if (assignment.semesterId && enrolled.semesterId && assignment.semesterId !== enrolled.semesterId) {
      throw new ForbiddenException('This assignment is restricted to your semester');
    }

    const submittedAt = new Date();
    const late = submittedAt > assignment.dueAt;
    const existing = await this.prisma.assignmentSubmission.findUnique({
      where: { assignmentId_studentProfileId: { assignmentId, studentProfileId: profile.id } },
    });

    if (existing && existing.submittedAt) {
      throw new BadRequestException(
        'You have already submitted this assignment. A lecturer must re-open it for you to submit again.',
      );
    }
    if (late && !assignment.allowLate && !existing?.reopenedAt) {
      throw new BadRequestException('Submission deadline has passed');
    }

    let answers: { questionId: string; text?: string; optionId?: string }[] = [];
    if (answersJson && answersJson.trim()) {
      try {
        answers = JSON.parse(answersJson);
      } catch {
        throw new BadRequestException('answers must be a valid JSON array');
      }
    }
    const questionMap = new Map(assignment.questions.map((q) => [q.id, q]));
    if (answers.some((a) => !questionMap.has(a.questionId))) {
      throw new BadRequestException('One or more answers reference an unknown question');
    }
    if (assignment.type === 'MCQ') {
      const answered = new Set(answers.map((a) => a.questionId));
      if (assignment.questions.length !== answered.size || !answers.every((a) => a.optionId)) {
        throw new BadRequestException('Please answer every multiple-choice question');
      }
    }

    const submission = await this.prisma.assignmentSubmission.upsert({
      where: { assignmentId_studentProfileId: { assignmentId, studentProfileId: profile.id } },
      update: {
        content: content || existing?.content,
        url: file ? `/api/v1/assignments/uploads/stream/${file.filename}` : existing?.url,
        fileName: file ? file.originalname : existing?.fileName,
        mimeType: file ? file.mimetype : existing?.mimeType,
        fileSize: file ? file.size : existing?.fileSize,
        submittedAt,
        status: late ? 'LATE' : 'SUBMITTED',
        attempts: existing && existing.submittedAt ? existing.attempts + 1 : 1,
        reopenedAt: null,
      },
      create: {
        assignmentId,
        studentProfileId: profile.id,
        content,
        url: file ? `/api/v1/assignments/uploads/stream/${file.filename}` : null,
        fileName: file ? file.originalname : null,
        mimeType: file ? file.mimetype : null,
        fileSize: file ? file.size : null,
        submittedAt,
        status: late ? 'LATE' : 'SUBMITTED',
        attempts: 1,
        reopenedAt: null,
      },
    });

    // Store the answers for this attempt.
    await this.prisma.assignmentAnswer.deleteMany({ where: { submissionId: submission.id } });
    if (answers.length) {
      await this.prisma.assignmentAnswer.createMany({
        data: answers.map((a) => {
          const q = questionMap.get(a.questionId);
          const opt = q?.options.find((o) => o.id === a.optionId);
          return {
            submissionId: submission.id,
            questionId: a.questionId,
            optionId: opt?.id ?? null,
            textAnswer: a.text ?? null,
            isCorrect: opt?.isCorrect ?? false,
          };
        }),
      });
    }

    // Multiple-choice assignments are auto-marked; the lecturer reviews and finalises the grade.
    let autoGrade: number | null = null;
    if (assignment.type === 'MCQ' && assignment.questions.length) {
      const earned = assignment.questions.reduce((acc, q) => {
        const opt = q.options.find((o) => o.id === answers.find((x) => x.questionId === q.id)?.optionId);
        return acc + (opt?.isCorrect ? q.points : 0);
      }, 0);
      const totalPoints = assignment.questions.reduce((acc, q) => acc + q.points, 0) || 1;
      autoGrade = Math.min(assignment.maxMarks, Math.round((earned / totalPoints) * assignment.maxMarks));
      await this.prisma.assignmentSubmission.update({ where: { id: submission.id }, data: { grade: autoGrade } });
    }

    return { ...submission, autoGrade };
  }

  private deadlineStatus(dueAt: Date, allowLate: boolean): 'OPEN' | 'CLOSED' | 'OVERDUE' {
    const now = new Date();
    if (dueAt > now) return 'OPEN';
    return allowLate ? 'OVERDUE' : 'CLOSED';
  }

  private async classesOf(studentProfileId: string) {
    const rows = await this.prisma.classMembership.findMany({
      where: { studentProfileId },
      select: { sectionId: true },
    });
    return rows.map((r) => r.sectionId);
  }

  private isVisibleToStudent(
    assignment: { courseId: string; class: string | null; sectionIds: string[]; semesterId: string | null },
    enrollments: { courseId: string; class: string | null; semesterId: string | null }[],
    classes: string[],
  ): boolean {
    if (assignment.sectionIds.length && !assignment.sectionIds.some((id) => classes.includes(id))) return false;
    const matches = enrollments.filter((e) => e.courseId === assignment.courseId);
    if (matches.length === 0) return false;
    return matches.some((e) => {
      if (!assignment.sectionIds.length && assignment.class && e.class && assignment.class !== e.class) return false;
      if (assignment.semesterId && e.semesterId && assignment.semesterId !== e.semesterId) return false;
      return true;
    });
  }

  /** Results can be held back until fees are cleared, when the university's rule says so. */
  private async withheld(profileId: string) {
    const money = await this.clearance.evaluateOne(profileId, 'RESULTS');
    if (!money.blocked) return null;
    return {
      withheld: true as const,
      message: `Your results are held until your fees are cleared (balance ${money.balance.toFixed(2)}). Please contact the finance office.`,
    };
  }

  /** The running semester (e.g. "Semester 1", "2025/2026"), preferring one the student is enrolled in. */
  async currentSemester(userId: string) {
    const profile = await this.profileFor(userId);
    const active = await this.prisma.semester.findMany({
      where: { status: 'ACTIVE' },
      include: { academicYear: { select: { id: true, name: true } } },
      orderBy: { startDate: 'desc' },
    });
    const mine = await this.prisma.studentEnrollment.findFirst({
      where: { studentProfileId: profile.id, status: { not: 'DROPPED' }, ...CURRENT_ENROLLMENT },
      select: { semesterId: true },
    });
    const sem = active.find((s) => s.id === mine?.semesterId) ?? active[0];
    return {
      semester: sem
        ? { id: sem.id, name: sem.name, code: sem.code, number: sem.number, academicYear: sem.academicYear }
        : null,
    };
  }

  /** Semesters the student has results in, newest first, for the results filter. */
  private async resultSemesters(profileId: string) {
    const rows = await this.prisma.assessmentGrade.findMany({
      where: { studentProfileId: profileId, status: 'PUBLISHED', semesterId: { not: null } },
      select: { semesterId: true },
      distinct: ['semesterId'],
    });
    // The running semester is always offered, even before any result is published in it.
    const current = await this.prisma.studentEnrollment.findMany({
      where: { studentProfileId: profileId, status: { not: 'DROPPED' }, ...CURRENT_ENROLLMENT },
      select: { semesterId: true },
      distinct: ['semesterId'],
    });
    const ids = new Set([...rows, ...current].map((r) => r.semesterId as string).filter(Boolean));
    const semesters = await this.prisma.semester.findMany({
      where: { id: { in: [...ids] } },
      include: { academicYear: { select: { name: true } } },
      orderBy: { startDate: 'desc' },
    });
    return semesters.map((s) => ({
      id: s.id,
      name: s.name,
      academicYear: s.academicYear.name,
      isActive: s.status === 'ACTIVE',
    }));
  }

  async results(userId: string, semesterId?: string) {
    const profile = await this.profileFor(userId);
    const held = await this.withheld(profile.id);
    if (held) return { studentId: profile.studentId, ...held, results: [], semesters: [] };
    const [all, semesters] = await Promise.all([
      publishedResults(this.prisma, [profile.id]),
      this.resultSemesters(profile.id),
    ]);
    const results = semesterId ? all.filter((r) => r.semesterId === semesterId) : all;
    return {
      studentId: profile.studentId,
      semesters,
      results: results.map((r) => ({
        id: r.id,
        semester: r.semester,
        score: r.score,
        grade: r.grade,
        points: r.points,
        credits: r.course.credits,
        course: { id: r.course.id, code: r.course.code, title: r.course.title, credits: r.course.credits },
      })),
    };
  }

  /** Interim marks are held until a share of the fees is paid, when the university's rule says so. */
  private async interimHeld(profileId: string) {
    const money = await this.clearance.evaluateOne(profileId, 'RESULTS');
    if (!money.interimBlocked) return null;
    const need = (await this.clearance.policy('RESULTS')).minPaidPercent;
    return {
      withheld: true as const,
      message: `Your marks are held until you have paid at least ${need}% of your fees (you have paid ${money.paidPercent.toFixed(0)}%). Please contact the finance office.`,
    };
  }

  /**
   * Released marks grouped by semester (the running one first), then by course, so a past
   * semester's subjects are never mixed with the current one's. Interim marks (mid-term, CAT,
   * assignments) show as soon as they are entered, once any part-payment rule is met; the final
   * exam shows only after results are published and any outstanding balance is paid.
   */
  async examMarks(userId: string, semesterId?: string) {
    const profile = await this.profileFor(userId);
    const [interimHold, finalHold] = await Promise.all([this.interimHeld(profile.id), this.withheld(profile.id)]);
    const empty = { studentId: profile.studentId, semesters: [] as never[] };
    if (interimHold) return { ...empty, ...interimHold };

    const marks = await this.prisma.examMark.findMany({
      where: {
        studentProfileId: profile.id,
        exam: {
          released: true,
          ...(semesterId ? { semesterId } : {}),
          ...(finalHold ? { type: { not: 'FINAL' } } : {}),
        },
      },
      include: {
        exam: { include: { course: { select: { id: true, code: true, title: true } } } },
      },
      orderBy: [{ exam: { course: { code: 'asc' } } }, { exam: { date: 'asc' } }],
    });
    const items = await this.prisma.assessmentItemScore.findMany({
      where: { studentProfileId: profile.id, ...(semesterId ? { item: { semesterId } } : {}) },
      include: { item: { include: { course: { select: { id: true, code: true, title: true } } } } },
      orderBy: [{ item: { course: { code: 'asc' } } }, { item: { createdAt: 'asc' } }],
    });

    type CourseRef = { id: string; code: string; title: string };
    type Group = { course: CourseRef; exams: unknown[]; items: unknown[] };
    const bySemester = new Map<string, Map<string, Group>>();
    const group = (semId: string | null, course: CourseRef) => {
      const sKey = semId ?? 'none';
      if (!bySemester.has(sKey)) bySemester.set(sKey, new Map());
      const courses = bySemester.get(sKey)!;
      if (!courses.has(course.id)) courses.set(course.id, { course, exams: [], items: [] });
      return courses.get(course.id)!;
    };
    for (const m of marks) {
      group(m.exam.semesterId, m.exam.course).exams.push({
        examId: m.examId,
        title: m.exam.title,
        type: m.exam.type,
        maxMarks: m.exam.maxMarks,
        weightPct: m.exam.weightPct,
        score: m.score,
        remarks: m.remarks,
        date: m.exam.date,
        status: m.exam.status,
      });
    }
    for (const s of items) {
      group(s.item.semesterId, s.item.course).items.push({
        id: s.itemId,
        name: s.item.name,
        score: s.score,
        maxMarks: s.item.maxMarks,
      });
    }

    const ids = [...bySemester.keys()].filter((k) => k !== 'none');
    const sems = await this.prisma.semester.findMany({
      where: { id: { in: ids } },
      include: { academicYear: { select: { name: true } } },
    });
    // Running semester first, then the most recent.
    sems.sort((a, b) => Number(b.status === 'ACTIVE') - Number(a.status === 'ACTIVE') || b.startDate.getTime() - a.startDate.getTime());
    return {
      studentId: profile.studentId,
      ...(finalHold ? { finalWithheld: finalHold.message } : {}),
      semesters: sems.map((s) => ({
        id: s.id,
        name: s.name,
        academicYear: s.academicYear.name,
        isActive: s.status === 'ACTIVE',
        courses: [...bySemester.get(s.id)!.values()],
      })),
    };
  }

  async transcript(userId: string) {
    const profile = await this.profileFor(userId);
    const held = await this.withheld(profile.id);
    if (held) return { studentId: profile.studentId, name: `${profile.user.firstName} ${profile.user.lastName}`, program: profile.program, gpa: '0.00', totalCredits: 0, results: [], ...held } as never;
    const results = await publishedResults(this.prisma, [profile.id]);
    const mapped = results.map(({ course, ...r }) => ({
      ...r,
      course: { code: course.code, title: course.title, credits: course.credits },
    }));
    const totalCredits = earnedCredits(results);
    const average = (gpa(bestAttempts(results)) ?? 0).toFixed(2);
    return {
      studentId: profile.studentId,
      name: `${profile.user.firstName} ${profile.user.lastName}`,
      program: profile.program,
      gpa: average,
      totalCredits,
      results: mapped,
    };
  }

  async transcriptPdf(userId: string) {
    const profile = await this.profileFor(userId);
    const held = await this.withheld(profile.id);
    if (held) throw new ForbiddenException(held.message);
    return transcriptPdf(this.prisma, profile.id);
  }

  async fees(userId: string) {
    const profile = await this.profileFor(userId);
    const invoices = await this.prisma.invoice.findMany({
      where: { studentProfileId: profile.id },
      include: { payments: { orderBy: { paidAt: 'desc' } }, installments: { orderBy: { seq: 'asc' } } },
      orderBy: { createdAt: 'desc' },
    });
    // Cancelled invoices are shown but do not count towards what is owed.
    const live = invoices.filter((i) => i.status !== 'CANCELLED');
    const totalBilled = live.reduce((sum, i) => sum + i.amount, 0);
    const totalPaid = live.reduce((sum, i) => sum + i.paidAmount, 0);
    return {
      studentId: profile.studentId,
      totalBilled,
      totalPaid,
      totalDue: totalBilled - totalPaid,
      invoices,
    };
  }

  async paymentReceipt(userId: string, paymentId: string): Promise<Buffer> {
    const profile = await this.profileFor(userId);
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { invoice: { select: { studentProfileId: true } } },
    });
    if (!payment) throw new NotFoundException('Payment not found');
    if (payment.invoice.studentProfileId !== profile.id) {
      throw new ForbiddenException('This payment does not belong to you');
    }
    return this.finance.generateReceiptBuffer(paymentId);
  }

  async notifications(userId: string) {
    const profile = await this.profileFor(userId);
    const notifications = await this.prisma.studentNotification.findMany({
      where: { studentProfileId: profile.id },
      orderBy: { createdAt: 'desc' },
    });
    return {
      studentId: profile.studentId,
      unread: notifications.filter((n) => !n.readAt).length,
      notifications,
    };
  }

  async markNotificationRead(userId: string, notificationId: string) {
    const profile = await this.profileFor(userId);
    const n = await this.prisma.studentNotification.findFirst({
      where: { id: notificationId, studentProfileId: profile.id },
    });
    if (!n) throw new NotFoundException('Notification not found');
    return this.prisma.studentNotification.update({
      where: { id: notificationId },
      data: { readAt: new Date() },
    });
  }
}