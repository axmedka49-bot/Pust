import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { FinanceService } from '../finance/finance.service';

interface AssignmentFile {
  originalname: string;
  mimetype: string;
  size: number;
  filename: string;
}

@Injectable()
export class StudentPortalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly finance: FinanceService,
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
      where: { studentProfileId: profile.id },
      include: { course: true },
      orderBy: { course: { code: 'asc' } },
    });
    return {
      studentId: profile.studentId,
      courses: enrollments.map((e) => e.course),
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
      where: { studentProfileId: profile.id },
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
      where: { studentProfileId: profile.id },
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

    const enrolled = await this.prisma.studentEnrollment.findUnique({
      where: { studentProfileId_courseId: { studentProfileId: profile.id, courseId: assignment.courseId } },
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

  async results(userId: string) {
    const profile = await this.profileFor(userId);
    const results = await this.prisma.courseResult.findMany({
      where: { studentProfileId: profile.id },
      include: { course: true },
      orderBy: { course: { code: 'asc' } },
    });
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
    return {
      studentId: profile.studentId,
      courses: [...byCourse.values()],
    };
  }

  async transcript(userId: string) {
    const profile = await this.profileFor(userId);
    const results = await this.prisma.courseResult.findMany({
      where: { studentProfileId: profile.id },
      include: { course: true },
      orderBy: { course: { code: 'asc' } },
    });
    const mapped = results.map((r) => ({
      id: r.id,
      semester: r.semester,
      score: r.score,
      grade: r.grade,
      points: r.points,
      credits: r.course.credits,
      course: { code: r.course.code, title: r.course.title, credits: r.course.credits },
    }));
    const totalCredits = mapped.reduce((sum, r) => sum + (r.credits ?? 0), 0);
    const graded = mapped.filter((r) => r.points > 0);
    const gradedCredits = graded.reduce((sum, r) => sum + (r.credits ?? 0), 0);
    const gpa = gradedCredits
      ? (graded.reduce((sum, r) => sum + (r.points ?? 0) * (r.credits ?? 0), 0) / gradedCredits).toFixed(2)
      : '0.00';
    return {
      studentId: profile.studentId,
      name: `${profile.user.firstName} ${profile.user.lastName}`,
      program: profile.program,
      gpa,
      totalCredits,
      results: mapped,
    };
  }

  async fees(userId: string) {
    const profile = await this.profileFor(userId);
    const invoices = await this.prisma.invoice.findMany({
      where: { studentProfileId: profile.id },
      include: { payments: { orderBy: { paidAt: 'desc' } } },
      orderBy: { createdAt: 'desc' },
    });
    const totalBilled = invoices.reduce((sum, i) => sum + i.amount, 0);
    const totalPaid = invoices.reduce((sum, i) => sum + i.paidAmount, 0);
    return {
      studentId: profile.studentId,
      totalBilled,
      totalPaid,
      totalDue: totalBilled - totalPaid,
      invoices,
    };
  }

  async payInvoice(userId: string, invoiceId: string, body: { amount: number; method?: string; ref?: string }) {
    const profile = await this.profileFor(userId);
    const invoice = await this.prisma.invoice.findUnique({ where: { id: invoiceId } });
    if (!invoice) throw new NotFoundException('Invoice not found');
    if (invoice.studentProfileId !== profile.id) throw new BadRequestException('Invoice does not belong to this student');
    if (invoice.status === 'CANCELLED') throw new BadRequestException('Cannot pay a cancelled invoice');
    if (invoice.status === 'PAID') throw new BadRequestException('Invoice is already fully paid');

    const outstanding = invoice.amount - invoice.paidAmount;
    if (body.amount <= 0) throw new BadRequestException('Payment amount must be positive');
    if (body.amount > outstanding + 0.001) throw new BadRequestException(`Payment exceeds outstanding balance of ${outstanding.toFixed(2)}`);

    const paidAmount = invoice.paidAmount + body.amount;
    const status = paidAmount >= invoice.amount ? 'PAID' : paidAmount > 0 ? 'PARTIALLY_PAID' : 'PENDING';

    await this.prisma.$transaction([
      this.prisma.payment.create({
        data: {
          invoiceId,
          amount: body.amount,
          method: (body.method as any) ?? 'MOBILE_MONEY',
          ref: body.ref,
        },
      }),
      this.prisma.invoice.update({
        where: { id: invoiceId },
        data: { paidAmount, status: status as any },
      }),
    ]);

    // Sync tuition if linked
    const tuition = await this.prisma.tuition.findUnique({ where: { invoiceId } });
    if (tuition) {
      await this.prisma.tuition.update({
        where: { id: tuition.id },
        data: { paidAmount, status: status as any },
      });
    }

    return this.fees(userId);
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