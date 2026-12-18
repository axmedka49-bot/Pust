import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { FinanceService } from '../finance/finance.service';
import { ClearanceService } from '../finance/clearance.service';

interface AssignmentFile {
  originalname: string;
  mimetype: string;
  size: number;
  filename: string;
}
import { bestAttempts, earnedCredits, gpa, publishedResults } from '../academics/results.util';

import { transcriptPdf } from '../academics/transcript';

@Injectable()
export class StudentPortalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly finance: FinanceService,
    private readonly clearance: ClearanceService,
  ) {}

  private async profileFor(userId: string) {
    const profile = await this.prisma.studentProfile.findUnique({
      where: { userId },
      include: { user: true, campus: true },
    });
    if (!profile) throw new NotFoundException('Student profile not found for this account');
    return profile;
  }

  async courses(userId: string) {
    const profile = await this.profileFor(userId);
    const enrollments = await this.prisma.studentEnrollment.findMany({
      where: { studentProfileId: profile.id, status: { not: 'DROPPED' } },
      include: {
        course: {
          include: {
            departmentInfo: { select: { name: true } },
            courseAssignments: {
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
        const assigned =
          courseAssignments.find((a) => a.semesterId === semesterId) ?? courseAssignments[0];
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
    const records = await this.prisma.attendanceRecord.findMany({
      where: { studentProfileId: profile.id },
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
      where: { studentProfileId: profile.id, status: { not: 'DROPPED' } },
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
    const visible = assignments.filter((a) => this.isVisibleToStudent(a, enrollments));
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
      where: { studentProfileId: profile.id, status: { not: 'DROPPED' } },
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
    if (!this.isVisibleToStudent(assignment, enrollments)) {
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
      where: { studentProfileId: profile.id, courseId: assignment.courseId, status: { not: 'DROPPED' } },
      orderBy: { enrolledAt: 'desc' },
    });
    if (!enrolled) throw new NotFoundException('Not enrolled in this course');
    if (assignment.class && enrolled.class && assignment.class !== enrolled.class) {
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

  private isVisibleToStudent(
    assignment: { courseId: string; class: string | null; semesterId: string | null },
    enrollments: { courseId: string; class: string | null; semesterId: string | null }[],
  ): boolean {
    const matches = enrollments.filter((e) => e.courseId === assignment.courseId);
    if (matches.length === 0) return false;
    return matches.some((e) => {
      if (assignment.class && e.class && assignment.class !== e.class) return false;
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

  async results(userId: string) {
    const profile = await this.profileFor(userId);
    const held = await this.withheld(profile.id);
    if (held) return { studentId: profile.studentId, ...held, results: [] };
    const results = await publishedResults(this.prisma, [profile.id]);
    return {
      studentId: profile.studentId,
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

  async examMarks(userId: string) {
    const profile = await this.profileFor(userId);
    const held = await this.withheld(profile.id);
    if (held) return { studentId: profile.studentId, ...held, courses: [], assessmentItems: [] } as never;
    const marks = await this.prisma.examMark.findMany({
      where: { studentProfileId: profile.id, exam: { released: true } },
      include: {
        exam: { include: { course: { select: { id: true, code: true, title: true } } } },
      },
      orderBy: [{ exam: { course: { code: 'asc' } } }, { exam: { date: 'asc' } }],
    });
    const byCourse = new Map<string, { course: { id: string; code: string; title: string }; exams: unknown[] }>();
    for (const m of marks) {
      const key = m.exam.course.id;
      if (!byCourse.has(key)) {
        byCourse.set(key, { course: m.exam.course, exams: [] });
      }
      byCourse.get(key)!.exams.push({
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
    const items = await this.prisma.assessmentItemScore.findMany({
      where: { studentProfileId: profile.id },
      include: {
        item: {
          include: {
            course: { select: { code: true, title: true } },
            semester: { select: { name: true } },
          },
        },
      },
      orderBy: [{ item: { course: { code: 'asc' } } }, { item: { createdAt: 'asc' } }],
    });

    return {
      studentId: profile.studentId,
      courses: [...byCourse.values()],
      assessmentItems: items.map((s) => ({
        id: s.itemId,
        course: `${s.item.course.code} ${s.item.course.title}`,
        semester: s.item.semester.name,
        name: s.item.name,
        score: s.score,
        maxMarks: s.item.maxMarks,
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