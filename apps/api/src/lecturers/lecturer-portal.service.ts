import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AttendanceStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  GradeSubmissionPortalDto,
  SaveAttendanceDto,
  SaveMarksPortalDto,
  SendMessageDto,
} from './dto/lecturer-portal.dto';
import { CreateAssignmentDto, UpdateAssignmentDto } from '../assignments/dto/assignments.dto';


function toDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = `${d.getMonth() + 1}`.padStart(2, '0');
  const day = `${d.getDate()}`.padStart(2, '0');
  return `${y}-${m}-${day}`;
}
import { programCourses } from '../academics/curriculum.util';
import { ClearanceService } from '../finance/clearance.service';
import { components, ensureExam, recompute } from '../exams/mark-components';
import { ItemScoreInput, listItems, saveItemScores } from '../exams/assessment-items';
import { classesOf, NOTHING, registrationsOf, Teaching, teachingOf } from './teaching';

/** Only the running (ACTIVE) semester is visible in the lecturer portal; ended ones drop out. */
const CURRENT_SEMESTER: Prisma.SemesterWhereInput = { status: 'ACTIVE' };
const CURRENT_ENROLLMENT: Prisma.StudentEnrollmentWhereInput = { semesterRef: CURRENT_SEMESTER };
/** Assignments tied to a semester must belong to the running one; unscoped ones stay. */
const CURRENT_ASSIGNMENT: Prisma.AssignmentWhereInput = { OR: [{ semesterId: null }, { semester: CURRENT_SEMESTER }] };

@Injectable()
export class LecturerPortalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly clearance: ClearanceService,
  ) {}

  // ------------------------------------------------ current user resolution
  private async userFor(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, firstName: true, lastName: true, email: true, campusId: true },
    });
    if (!user) throw new NotFoundException('Account not found');
    return user;
  }

  /** Courses the lecturer teaches in the current (ACTIVE) semester: course assignments + timetable slots. */
  async myCourseIds(userId: string): Promise<string[]> {
    const teaching = await this.teaching(userId);
    return [...new Set(teaching.map((t) => t.courseId))];
  }

  private teaching(userId: string, semester: Prisma.SemesterWhereInput = CURRENT_SEMESTER) {
    return teachingOf(this.prisma, userId, semester);
  }

  /** This semester's registrations of the students the lecturer actually teaches. */
  private async taught(userId: string, courseId?: string): Promise<Prisma.StudentEnrollmentWhereInput> {
    return { AND: [registrationsOf(await this.teaching(userId), courseId), CURRENT_ENROLLMENT] };
  }

  /** How many of their own students are registered on each course. */
  private async headcount(userId: string) {
    const rows = await this.prisma.studentEnrollment.groupBy({
      by: ['courseId'],
      where: await this.taught(userId),
      _count: true,
    });
    return new Map(rows.map((r) => [r.courseId, r._count]));
  }

  private async myCourse(userId: string, courseId: string) {
    const ids = await this.myCourseIds(userId);
    if (!ids.includes(courseId)) throw new NotFoundException('Course not found for this lecturer');
    const course = await this.prisma.course.findUnique({ where: { id: courseId } });
    if (!course) throw new NotFoundException('Course not found');
    return course;
  }

  // ---------------------------------------------------------------- Overview
  async overview(userId: string) {
    const user = await this.userFor(userId);
    const courseIds = await this.myCourseIds(userId);
    const [courses, assignments, ungradedSubmissions, messages, roster] = await Promise.all([
      this.prisma.course.findMany({
        where: { id: { in: courseIds } },
        select: { id: true, code: true, title: true },
      }),
      this.prisma.assignment.count({ where: await this.myAssignments(userId) }),
      this.prisma.assignmentSubmission.count({ where: await this.ungraded(userId) }),
      this.prisma.message.count({ where: { senderId: userId } }),
      this.prisma.studentEnrollment.count({ where: { ...(await this.taught(userId)), status: 'REGISTERED' } }),
    ]);
    return {
      lecturer: { id: user.id, name: `${user.firstName} ${user.lastName}`, email: user.email },
      courses,
      courseCount: courses.length,
      studentCount: roster,
      assignmentCount: assignments,
      pendingGradingCount: ungradedSubmissions,
      messageCount: messages,
    };
  }

  // ------------------------------------------------------------------ Courses
  async myCourses(userId: string) {
    const user = await this.userFor(userId);
    const courseIds = await this.myCourseIds(userId);
    const courses = await this.prisma.course.findMany({
      where: { id: { in: courseIds } },
      include: {
        departmentInfo: { select: { name: true } },
        faculty: { select: { name: true } },
      },
      orderBy: { code: 'asc' },
    });
    const headcount = await this.headcount(userId);
    const own = await this.prisma.assignment.groupBy({
      by: ['courseId'],
      where: await this.myAssignments(userId),
      _count: true,
    });
    const assignments = own.reduce((sum, a) => sum + a._count, 0);
    const ungraded = await this.prisma.assignmentSubmission.count({ where: await this.ungraded(userId) });
    return {
      lecturer: { id: user.id, name: `${user.firstName} ${user.lastName}`, email: user.email },
      courseCount: courses.length,
      studentCount: courses.reduce((sum, c) => sum + (headcount.get(c.id) ?? 0), 0),
      assignmentCount: assignments,
      pendingGradingCount: ungraded,
      courses: courses.map((c) => ({
        id: c.id,
        code: c.code,
        title: c.title,
        credits: c.credits,
        department: c.departmentInfo?.name,
        faculty: c.faculty?.name,
        students: headcount.get(c.id) ?? 0,
        assignments: own.find((a) => a.courseId === c.id)?._count ?? 0,
      })),
    };
  }

  // --------------------------------------------------------------- Timetable
  async timetable(userId: string) {
    const courseIds = await this.myCourseIds(userId);
    const slots = await this.prisma.timetableSlot.findMany({
      // Own classes only: another lecturer may teach another section of the same course.
      where: {
        OR: [{ lecturerId: userId }, { lecturerId: null, courseId: { in: courseIds } }],
        AND: { OR: [{ semesterId: null }, { semester: { status: { notIn: ['COMPLETED', 'CLOSED'] } } }] },
      },
      include: {
        section: { select: { name: true, batch: { select: { code: true } } } },
        course: { select: { id: true, code: true, title: true } },
        room: { select: { id: true, code: true, name: true } },
        semester: { select: { id: true, name: true } },
      },
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
    });
    const now = new Date();
    return {
      weekly: slots.filter((s) => s.date === null),
      upcoming: slots.filter((s) => s.date !== null && s.date >= now),
    };
  }

  // -------------------------------------------------------------- Attendance
  async attendance(courseId: string, userId: string, date?: string) {
    const course = await this.myCourse(userId, courseId);
    const target = date ? new Date(`${date}T00:00:00`) : new Date();
    const start = new Date(target);
    start.setHours(0, 0, 0, 0);
    const end = new Date(target);
    end.setHours(23, 59, 59, 999);

    const roster = await this.prisma.studentEnrollment.findMany({
      where: { ...(await this.taught(userId, courseId)), status: 'REGISTERED' },
      include: {
        studentProfile: {
          include: { user: { select: { id: true, firstName: true, lastName: true } } },
        },
      },
      orderBy: { enrolledAt: 'asc' },
    });

    // Another class's register for the same day is not this one's.
    const mine = { in: roster.map((r) => r.studentProfileId) };
    const records = await this.prisma.attendanceRecord.findMany({
      where: { courseId, studentProfileId: mine, date: { gte: start, lte: end } },
    });
    const statusByStudent = new Map(records.map((r) => [r.studentProfileId, r.status]));

    const sessionRows = await this.prisma.attendanceRecord.findMany({
      where: { courseId, studentProfileId: mine },
      select: { date: true },
      distinct: ['date'],
      orderBy: { date: 'desc' },
      take: 60,
    });

    // Attendance defaults to PRESENT; only LATE/ABSENT/EXCUSED are ever recorded explicitly.
    // Finance can stop attendance for students who have not paid; they are listed but not recorded.
    const money = await this.clearance.evaluate(roster.map((r) => r.studentProfileId), 'ATTENDANCE');
    const rosterRows = roster.map((r) => ({
      studentProfileId: r.studentProfileId,
      studentId: r.studentProfile.studentId,
      name: `${r.studentProfile.user.firstName} ${r.studentProfile.user.lastName}`,
      status: statusByStudent.get(r.studentProfileId) ?? 'PRESENT',
      blocked: money.get(r.studentProfileId)?.blocked ?? false,
    }));

    return {
      course: { id: course.id, code: course.code, title: course.title },
      date: date ?? toDateStr(target),
      taken: records.length > 0,
      roster: rosterRows,
      sessions: sessionRows.map((s) => toDateStr(s.date)),
      summary: this.summarizeStatuses(rosterRows.filter((r) => !r.blocked).map((r) => r.status)),
    };
  }

  async saveAttendance(courseId: string, userId: string, dto: SaveAttendanceDto) {
    const course = await this.myCourse(userId, courseId);
    const date = new Date(`${dto.date}T00:00:00`);
    const statusByStudent = new Map(
      (dto.records ?? []).map((r) => [r.studentProfileId, r.status as AttendanceStatus]),
    );

    const everyone = await this.prisma.studentEnrollment.findMany({
      where: { ...(await this.taught(userId, courseId)), status: 'REGISTERED' },
      select: { studentProfileId: true },
    });
    const mine = { in: everyone.map((e) => e.studentProfileId) };
    // Students finance has stopped for unpaid fees get no attendance record.
    const money = await this.clearance.evaluate(everyone.map((e) => e.studentProfileId), 'ATTENDANCE');
    const enrolled = everyone.filter((e) => !money.get(e.studentProfileId)?.blocked);
    const skipped = everyone.length - enrolled.length;
    const existing = await this.prisma.attendanceRecord.findMany({
      where: { courseId, date, studentProfileId: mine },
      select: { studentProfileId: true },
    });

    // A session is taken once. If this date already has records it is update-only:
    // we never create new records for it, only update the ones that exist.
    const updatable = existing.length > 0
      ? enrolled.filter((e) => existing.some((x) => x.studentProfileId === e.studentProfileId))
      : enrolled;

    let saved = 0;
    for (const e of updatable) {
      // Everyone defaults to PRESENT; only explicitly marked students get a non-default status.
      const status = statusByStudent.get(e.studentProfileId) ?? 'PRESENT';
      await this.prisma.attendanceRecord.upsert({
        where: { studentProfileId_courseId_date: { studentProfileId: e.studentProfileId, courseId, date } },
        update: { status },
        create: { studentProfileId: e.studentProfileId, courseId, date, status },
      });
      saved++;
    }
    await this.audit.record({
      userId,
      action: existing.length > 0 ? 'attendance.update' : 'attendance.save',
      entityType: 'Course',
      entityId: courseId,
      meta: { date: dto.date, saved, recorded: statusByStudent.size, skippedUnpaid: skipped },
    });
    const rows = await this.prisma.attendanceRecord.findMany({ where: { courseId, date, studentProfileId: mine } });
    return {
      ok: true,
      saved,
      skipped,
      summary: this.summarize(rows),
      course: { id: course.id, code: course.code, title: course.title },
    };
  }

  private summarize(rows: { status: string }[]) {
    const count: Record<string, number> = { PRESENT: 0, LATE: 0, ABSENT: 0, EXCUSED: 0 };
    for (const r of rows) count[r.status] = (count[r.status] ?? 0) + 1;
    return { total: rows.length, ...count };
  }

  private summarizeStatuses(statuses: string[]) {
    const count: Record<string, number> = { PRESENT: 0, LATE: 0, ABSENT: 0, EXCUSED: 0 };
    for (const s of statuses) count[s] = (count[s] ?? 0) + 1;
    return { total: statuses.length, ...count };
  }

  // -------------------------------------------------------------- Assignments
  async semesterRefs(userId: string) {
    await this.userFor(userId);
    const semesters = await this.prisma.semester.findMany({
      where: CURRENT_SEMESTER,
      select: { id: true, name: true, code: true, isActive: true },
      orderBy: { startDate: 'desc' },
    });
    return { data: semesters };
  }

  async assignmentCandidates(userId: string, courseId: string, semesterId?: string, classFilter?: string) {
    await this.myCourse(userId, courseId);
    const audience = await this.audience(userId, courseId, semesterId, classFilter);
    const rows = await this.assignedEnrollments(userId, {
      courseId,
      semesterId: semesterId ?? null,
      ...audience,
    });
    return {
      students: rows.map((e) => ({
        studentProfileId: e.studentProfileId,
        studentId: e.studentProfile.studentId,
        name: `${e.studentProfile.user.firstName} ${e.studentProfile.user.lastName}`,
      })),
    };
  }

  /** The lecturer's REGISTERED students who fall inside the assignment's semester and classes. */
  private async assignedEnrollments(
    userId: string,
    target: { courseId: string; semesterId: string | null; class: string | null; sectionIds: string[] },
  ) {
    const { courseId, semesterId, sectionIds } = target;
    // Free-text classes only apply when no real class was chosen.
    const classFilter = sectionIds.length ? null : target.class;
    const enrollments = await this.prisma.studentEnrollment.findMany({
      where: {
        ...(await this.taught(userId, courseId)),
        status: 'REGISTERED',
        ...(sectionIds.length && { studentProfile: { classMemberships: { some: { sectionId: { in: sectionIds } } } } }),
      },
      include: {
        studentProfile: { include: { user: { select: { id: true, firstName: true, lastName: true } } } },
      },
      orderBy: { enrolledAt: 'asc' },
    });
    return enrollments.filter(
      (e) =>
        (!semesterId || !e.semesterId || e.semesterId === semesterId) &&
        (!classFilter || !e.class || e.class === classFilter),
    );
  }

  /**
   * The classes to use for work set on a course. A lecturer limited to certain classes
   * gets all of those unless they name one; otherwise a name that matches a class picks it,
   * and any other text is kept as it was typed.
   */
  private async audience(userId: string, courseId: string, semesterId?: string | null, name?: string | null) {
    const teaching = await this.teaching(userId);
    const own = classesOf(teaching, courseId);
    const names = (name ?? '').split(',').map((n) => n.trim().toLowerCase()).filter(Boolean);
    if (!own && !names.length) return { class: name || null, sectionIds: [] as string[] };

    const sections = await this.prisma.batchSection.findMany({
      where: own
        ? { id: { in: own }, ...(semesterId && { semesterId }) }
        : { semester: semesterId ? { id: semesterId } : CURRENT_SEMESTER },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });
    const chosen = names.length ? sections.filter((s) => names.includes(s.name.toLowerCase())) : sections;
    if (!chosen.length) {
      if (own) throw new BadRequestException(`You do not teach ${name || 'a class'} for this course in that semester`);
      return { class: name ?? null, sectionIds: [] as string[] };
    }
    return { class: [...new Set(chosen.map((s) => s.name))].join(', '), sectionIds: chosen.map((s) => s.id) };
  }

  /** Whether an assignment reaches any of the classes the lecturer teaches. */
  private reaches(teaching: Teaching[], assignment: { courseId: string; sectionIds: string[] }) {
    const own = classesOf(teaching, assignment.courseId);
    return !own || !assignment.sectionIds.length || assignment.sectionIds.some((id) => own.includes(id));
  }

  /** This semester's assignments that concern the lecturer's classes. */
  private async myAssignments(userId: string): Promise<Prisma.AssignmentWhereInput> {
    const teaching = await this.teaching(userId);
    const courseIds = [...new Set(teaching.map((t) => t.courseId))];
    if (!courseIds.length) return NOTHING;
    return {
      AND: [
        CURRENT_ASSIGNMENT,
        {
          OR: courseIds.map((courseId) => {
            const own = classesOf(teaching, courseId);
            return {
              courseId,
              ...(own && { OR: [{ sectionIds: { isEmpty: true } }, { sectionIds: { hasSome: own } }] }),
            };
          }),
        },
      ],
    };
  }

  private async ungraded(userId: string): Promise<Prisma.AssignmentSubmissionWhereInput> {
    const students = await this.prisma.studentEnrollment.findMany({
      where: await this.taught(userId),
      select: { studentProfileId: true, courseId: true },
    });
    const byCourse = new Map<string, string[]>();
    for (const s of students) byCourse.set(s.courseId, [...(byCourse.get(s.courseId) ?? []), s.studentProfileId]);
    const assignments = await this.myAssignments(userId);
    if (!byCourse.size) return NOTHING;
    return {
      status: { in: ['SUBMITTED', 'LATE'] },
      OR: [...byCourse].map(([courseId, ids]) => ({
        studentProfileId: { in: ids },
        assignment: { AND: [assignments, { courseId }] },
      })),
    };
  }

  /** An assignment the lecturer may work with. Changing one needs all of its classes to be theirs. */
  private async myAssignment(userId: string, assignmentId: string, change = false) {
    const assignment = await this.prisma.assignment.findUnique({ where: { id: assignmentId } });
    if (!assignment) throw new NotFoundException('Assignment not found');
    await this.myCourse(userId, assignment.courseId);
    const teaching = await this.teaching(userId);
    if (!this.reaches(teaching, assignment)) throw new NotFoundException('Assignment not found');
    const own = classesOf(teaching, assignment.courseId);
    if (change && own && (!assignment.sectionIds.length || assignment.sectionIds.some((id) => !own.includes(id)))) {
      throw new ForbiddenException('This assignment also covers classes you do not teach');
    }
    return assignment;
  }

  /** Stops marks being recorded for a student of someone else's class. */
  private async mySubmission(userId: string, assignment: { id: string; courseId: string }, submissionId: string) {
    const submission = await this.prisma.assignmentSubmission.findUnique({ where: { id: submissionId } });
    if (!submission || submission.assignmentId !== assignment.id) throw new NotFoundException('Submission not found');
    const own = classesOf(await this.teaching(userId), assignment.courseId);
    if (own) {
      const member = await this.prisma.classMembership.count({
        where: { studentProfileId: submission.studentProfileId, sectionId: { in: own } },
      });
      if (!member) throw new NotFoundException('Submission not found');
    }
    return submission;
  }

  async classRefs(userId: string) {
    const rows = await this.prisma.studentEnrollment.findMany({
      where: await this.taught(userId),
      select: {
        class: true,
        semesterId: true,
        studentProfile: {
          select: { classMemberships: { select: { semesterId: true, section: { select: { name: true } } } } },
        },
      },
    });
    const names = rows.flatMap((r) => [
      r.class,
      r.studentProfile.classMemberships.find((m) => m.semesterId === r.semesterId)?.section.name,
    ]);
    return { data: [...new Set(names.filter((n): n is string => Boolean(n)))].sort() };
  }

  async assignments(userId: string, query: { courseId?: string; semesterId?: string; class?: string } = {}) {
    const students = await this.prisma.studentEnrollment.findMany({
      where: await this.taught(userId),
      select: { studentProfileId: true, courseId: true },
    });
    const mine = new Set(students.map((s) => `${s.courseId}:${s.studentProfileId}`));
    const rows = await this.prisma.assignment.findMany({
      where: {
        AND: [
          await this.myAssignments(userId),
          {
            courseId: query.courseId || undefined,
            semesterId: query.semesterId || undefined,
            // One assignment may name several classes.
            ...(query.class && { class: { contains: query.class } }),
          },
        ],
      },
      include: {
        course: { select: { id: true, code: true, title: true } },
        semester: { select: { id: true, name: true, code: true } },
        submissions: { select: { status: true, grade: true, submittedAt: true, studentProfileId: true } },
        questions: { include: { options: true }, orderBy: { order: 'asc' } },
      },
      orderBy: { dueAt: 'desc' },
    });
    for (const a of rows) a.submissions = a.submissions.filter((s) => mine.has(`${a.courseId}:${s.studentProfileId}`));
    return {
      assignments: rows.map((a) => ({
        id: a.id,
        title: a.title,
        description: a.description,
        type: a.type,
        questions: a.questions.map((q) => ({
          prompt: q.prompt,
          points: q.points,
          options: q.options.map((o) => ({ text: o.text, isCorrect: o.isCorrect })),
        })),
        dueAt: a.dueAt,
        maxMarks: a.maxMarks,
        published: a.published,
        allowLate: a.allowLate,
        weightPct: a.weightPct,
        class: a.class,
        course: a.course,
        semester: a.semester,
        submittedCount: a.submissions.filter((s) => s.status !== 'NOT_SUBMITTED').length,
        gradedCount: a.submissions.filter((s) => s.status === 'GRADED').length,
        totalStudents: a.submissions.length,
      })),
    };
  }

  async createAssignment(userId: string, dto: CreateAssignmentDto) {
    await this.myCourse(userId, dto.courseId);
    if (dto.semesterId) {
      const semester = await this.prisma.semester.findUnique({ where: { id: dto.semesterId } });
      if (!semester) throw new BadRequestException('Semester not found');
    }
    const type = dto.type === 'MCQ' ? 'MCQ' : 'DIRECT';
    const questions = dto.questions ?? [];
    if (type === 'MCQ' && questions.some((q) => !q.options || q.options.length < 2)) {
      throw new BadRequestException('Every MCQ question needs at least two options');
    }

    const audience = await this.audience(userId, dto.courseId, dto.semesterId, dto.class);
    const assignment = await this.prisma.assignment.create({
      data: {
        title: dto.title,
        courseId: dto.courseId,
        semesterId: dto.semesterId,
        ...audience,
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
      include: {
        course: { select: { id: true, code: true, title: true } },
        semester: { select: { id: true, name: true, code: true } },
        questions: { include: { options: true }, orderBy: { order: 'asc' } },
      },
    });

    // Assign the assignment to every enrolled student for this course/semester/class at once.
    const assigned = await this.assignedEnrollments(userId, assignment);
    if (assigned.length) {
      await this.prisma.assignmentSubmission.createMany({
        data: assigned.map((e) => ({ assignmentId: assignment.id, studentProfileId: e.studentProfileId, status: 'NOT_SUBMITTED' })),
        skipDuplicates: true,
      });
    }
    await this.audit.record({ userId, action: 'assignments.create', entityType: 'Assignment', entityId: assignment.id, meta: { title: assignment.title, type, assigned: assigned.length } });
    return assignment;
  }

  async updateAssignment(userId: string, assignmentId: string, dto: UpdateAssignmentDto) {
    const assignment = await this.myAssignment(userId, assignmentId, true);
    if (dto.courseId && dto.courseId !== assignment.courseId) {
      await this.myCourse(userId, dto.courseId);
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
        where: { assignmentId },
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
        where: { assignmentId, status: { not: 'NOT_SUBMITTED' } },
      });
      if (answered > 0) throw new BadRequestException('Cannot change questions or type after students have submitted');
    }
    if (dto.questions !== undefined && dto.questions.some((q) => type === 'MCQ' && (!q.options || q.options.length < 2))) {
      throw new BadRequestException('Every MCQ question needs at least two options');
    }
    const courseChanged = dto.courseId !== undefined && dto.courseId !== assignment.courseId;
    const audience =
      courseChanged || (dto.class !== undefined && dto.class !== assignment.class)
        ? await this.audience(
            userId,
            dto.courseId ?? assignment.courseId,
            dto.semesterId ?? assignment.semesterId,
            dto.class,
          )
        : {};
    const updated = await this.prisma.assignment.update({
      where: { id: assignmentId },
      data: {
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        ...(dto.courseId !== undefined ? { courseId: dto.courseId } : {}),
        ...(dto.semesterId !== undefined ? { semesterId: dto.semesterId } : {}),
        ...audience,
        ...(dto.type !== undefined ? { type } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.dueAt !== undefined ? { dueAt: new Date(dto.dueAt) } : {}),
        ...(dto.maxMarks !== undefined ? { maxMarks: dto.maxMarks } : {}),
        ...(dto.published !== undefined ? { published: dto.published } : {}),
        ...(dto.allowLate !== undefined ? { allowLate: dto.allowLate } : {}),
        ...(dto.weightPct !== undefined ? { weightPct: dto.weightPct } : {}),
      },
      include: {
        course: { select: { id: true, code: true, title: true } },
        semester: { select: { id: true, name: true, code: true } },
      },
    });
    if (dto.questions !== undefined) {
      await this.replaceQuestions(assignmentId, dto.questions);
    }
    await this.audit.record({ userId, action: 'assignments.update', entityType: 'Assignment', entityId: assignmentId });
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

  async deleteAssignment(userId: string, assignmentId: string) {
    await this.myAssignment(userId, assignmentId, true);
    await this.prisma.assignment.delete({ where: { id: assignmentId } });
    await this.audit.record({ userId, action: 'assignments.delete', entityType: 'Assignment', entityId: assignmentId });
    return { success: true };
  }

  async assignmentSubmissions(assignmentId: string, userId: string) {
    const assignment = await this.prisma.assignment.findUnique({
      where: { id: assignmentId },
      include: { questions: { include: { options: true }, orderBy: { order: 'asc' } } },
    });
    if (!assignment) throw new NotFoundException('Assignment not found');
    await this.myAssignment(userId, assignmentId);

    const enrolled = await this.assignedEnrollments(userId, assignment);
    const subs = await this.prisma.assignmentSubmission.findMany({
      where: { assignmentId },
      include: {
        studentProfile: { include: { user: { select: { id: true, firstName: true, lastName: true } } } },
        answers: { include: { option: true, question: { select: { prompt: true, points: true } } } },
        rubricScores: true,
      },
    });
    const subByProfile = new Map(subs.map((s) => [s.studentProfileId, s]));

    const roster = enrolled.map((e) => {
      const s = subByProfile.get(e.studentProfileId);
      return {
        id: s?.id ?? null,
        studentProfileId: e.studentProfileId,
        studentId: e.studentProfile.studentId,
        name: `${e.studentProfile.user.firstName} ${e.studentProfile.user.lastName}`,
        content: s?.content ?? null,
        url: s?.url ?? null,
        fileName: s?.fileName ?? null,
        submittedAt: s?.submittedAt ?? null,
        status: s?.status ?? 'NOT_SUBMITTED',
        grade: s?.grade ?? null,
        feedback: s?.feedback ?? null,
        attempts: s?.attempts ?? 1,
        answers: (s?.answers ?? []).map((a) => ({
          questionId: a.questionId,
          prompt: a.question?.prompt ?? '',
          points: a.question?.points ?? 1,
          textAnswer: a.textAnswer,
          optionId: a.optionId,
          optionText: a.option?.text ?? null,
          isCorrect: a.isCorrect,
        })),
      };
    });

    return {
      assignment: {
        id: assignment.id,
        title: assignment.title,
        type: assignment.type,
        description: assignment.description,
        maxMarks: assignment.maxMarks,
        dueAt: assignment.dueAt,
        class: assignment.class,
      },
      questions: assignment.questions.map((q) => ({
        id: q.id,
        prompt: q.prompt,
        points: q.points,
        options: q.options.map((o) => ({ id: o.id, text: o.text, isCorrect: o.isCorrect })),
      })),
      roster,
      submittedCount: roster.filter((r) => r.status !== 'NOT_SUBMITTED').length,
      gradedCount: roster.filter((r) => r.status === 'GRADED').length,
    };
  }

  async gradeSubmission(assignmentId: string, submissionId: string, dto: GradeSubmissionPortalDto, userId: string) {
    const assignment = await this.myAssignment(userId, assignmentId);
    const submission = await this.mySubmission(userId, assignment, submissionId);
    if (dto.grade !== undefined && dto.grade > assignment.maxMarks) {
      throw new BadRequestException(`Grade cannot exceed max marks (${assignment.maxMarks})`);
    }

    const updated = await this.prisma.assignmentSubmission.update({
      where: { id: submissionId },
      data: {
        ...(dto.grade !== undefined ? { grade: dto.grade } : {}),
        ...(dto.feedback !== undefined ? { feedback: dto.feedback } : {}),
        status: dto.grade !== undefined ? 'GRADED' : submission.status,
        gradedBy: userId,
        gradedAt: new Date(),
      },
    });
    await this.audit.record({
      userId,
      action: 'assignments.grade',
      entityType: 'AssignmentSubmission',
      entityId: submissionId,
      meta: { assignmentId, grade: dto.grade },
    });
    return updated;
  }

  async reopenSubmission(assignmentId: string, submissionId: string, userId: string) {
    const assignment = await this.myAssignment(userId, assignmentId);
    await this.mySubmission(userId, assignment, submissionId);

    await this.prisma.assignmentAnswer.deleteMany({ where: { submissionId } });
    const reopened = await this.prisma.assignmentSubmission.update({
      where: { id: submissionId },
      data: {
        content: null,
        url: null,
        fileName: null,
        mimeType: null,
        fileSize: null,
        submittedAt: null,
        status: 'NOT_SUBMITTED',
        grade: null,
        feedback: null,
        gradedBy: null,
        gradedAt: null,
        reopenedAt: new Date(),
      },
    });
    await this.audit.record({
      userId,
      action: 'assignments.reopen',
      entityType: 'AssignmentSubmission',
      entityId: submissionId,
      meta: { assignmentId },
    });
    return { success: true, submissionId: reopened.id };
  }

  // ------------------------------------------------------------- Grade entry
  async gradeEntryCourses(userId: string) {
    const courseIds = await this.myCourseIds(userId);
    const courses = await this.prisma.course.findMany({
      where: { id: { in: courseIds } },
      orderBy: { code: 'asc' },
    });
    const headcount = await this.headcount(userId);
    return {
      courses: courses.map((c) => ({ id: c.id, code: c.code, title: c.title, students: headcount.get(c.id) ?? 0 })),
    };
  }

  async examsForCourse(courseId: string, userId: string) {
    await this.myCourse(userId, courseId);
    const exams = await this.prisma.exam.findMany({
      where: { courseId },
      orderBy: { date: 'asc' },
      select: { id: true, title: true, type: true, maxMarks: true, date: true, status: true },
    });
    return { exams };
  }

  /** Active standard exam templates (single source used for grade entry). */
  async gradeEntryTemplates() {
    const templates = await this.prisma.examTemplate.findMany({
      where: { active: true },
      orderBy: { label: 'asc' },
      select: { id: true, type: true, label: true, maxMarks: true },
    });
    return { templates };
  }

  /** Programs that feature at least one course the lecturer teaches. */
  async gradeEntryPrograms(userId: string) {
    const courseIds = await this.myCourseIds(userId);
    const programs = await this.prisma.program.findMany({
      where: { curricula: { some: { status: { not: 'DRAFT' }, courses: { some: { courseId: { in: courseIds } } } } } },
      select: { id: true, code: true, name: true },
      orderBy: { name: 'asc' },
    });
    return { programs };
  }

  /** Courses of a given program that the lecturer teaches. */
  async gradeEntryProgramCourses(programId: string, userId: string) {
    const courseIds = await this.myCourseIds(userId);
    return { courses: await programCourses(this.prisma, programId, courseIds) };
  }

  /**
   * The semester a lecturer enters marks for: the one they are assigned to this course in,
   * preferring a current one. Several semesters can be marked active at once, so "the active
   * semester" alone is not a reliable answer.
   */
  private async semesterForMarks(userId: string, courseId: string) {
    const assigned = await this.prisma.courseAssignment.findMany({
      where: { lecturerId: userId, courseId },
      select: { semester: { select: { id: true, name: true, code: true, isActive: true, startDate: true } } },
    });
    const semesters = assigned.map((a) => a.semester).sort((a, b) => b.startDate.getTime() - a.startDate.getTime());
    const chosen = semesters.find((s) => s.isActive) ?? semesters[0];
    if (chosen) return chosen;
    return this.prisma.semester.findFirst({
      where: { isActive: true },
      orderBy: { startDate: 'desc' },
      select: { id: true, name: true, code: true, isActive: true, startDate: true },
    });
  }

  async findOrCreateExamForProgram(query: { templateId: string; programId: string; courseId: string }, userId: string) {
    const template = await this.prisma.examTemplate.findUnique({ where: { id: query.templateId } });
    if (!template) throw new NotFoundException('Exam template not found');
    const course = await this.myCourse(userId, query.courseId);
    const links = await programCourses(this.prisma, query.programId, [query.courseId]);
    if (!links.length) throw new BadRequestException('Course is not part of the selected program');
    const program = await this.prisma.program.findUnique({
      where: { id: query.programId },
      select: { id: true, code: true, name: true },
    });
    if (!program) throw new NotFoundException('Program not found');

    const component = (await components(this.prisma)).find((c) => c.templateId === template.id);
    if (!component) throw new BadRequestException('This assessment type is not in use. Ask the examination office');
    const semester = await this.semesterForMarks(userId, course.id);
    if (!semester) throw new BadRequestException('There is no semester to enter marks for. Ask the registrar to assign you to the course');
    const exam = await ensureExam(this.prisma, course.id, semester.id, component, userId);

    const enrollments = await this.prisma.studentEnrollment.findMany({
      where: {
        AND: [registrationsOf(await this.teaching(userId, { id: semester.id }), course.id)],
        semesterId: semester.id,
        status: 'REGISTERED',
        studentProfile: { programId: query.programId },
      },
      include: {
        studentProfile: { include: { user: { select: { id: true, firstName: true, lastName: true } } } },
      },
      orderBy: { enrolledAt: 'asc' },
    });
    const marks = await this.prisma.examMark.findMany({
      where: { examId: exam.id },
      select: { studentProfileId: true, score: true, remarks: true },
    });
    const markByStudent = new Map(marks.map((m) => [m.studentProfileId, m]));
    const items = component.key === 'assessment' ? await listItems(this.prisma, course.id, semester.id) : [];
    return {
      items: items.map((i) => ({ id: i.id, name: i.name, maxMarks: i.maxMarks })),
      assessmentMax: component.weight,
      exam: { id: exam.id, title: exam.title, type: exam.type, maxMarks: exam.maxMarks, status: exam.status },
      semester: { id: semester.id, name: semester.name, code: semester.code },
      course: { id: course.id, code: course.code, title: course.title },
      program,
      roster: enrollments.map((e) => ({
        studentProfileId: e.studentProfileId,
        studentId: e.studentProfile.studentId,
        name: `${e.studentProfile.user.firstName} ${e.studentProfile.user.lastName}`,
        score: markByStudent.get(e.studentProfileId)?.score ?? null,
        remarks: markByStudent.get(e.studentProfileId)?.remarks ?? null,
        itemScores: Object.fromEntries(
          items.map((i) => [i.id, i.scores.find((x) => x.studentProfileId === e.studentProfileId)?.score ?? null]),
        ),
      })),
    };
  }

  async saveItemScores(examId: string, scores: ItemScoreInput[], userId: string) {
    const exam = await this.prisma.exam.findUnique({ where: { id: examId } });
    if (!exam?.semesterId) throw new NotFoundException('Exam not found');
    await this.myCourse(userId, exam.courseId);
    const semesterId = exam.semesterId;
    await this.requireOwnStudents(userId, exam.courseId, semesterId, scores.map((s) => s.studentProfileId));
    await this.prisma.$transaction((tx) => saveItemScores(tx, exam.courseId, semesterId, scores, userId), {
      timeout: 30_000,
    });
    await this.audit.record({ userId, action: 'exams.enter-item-points', entityType: 'Exam', entityId: examId, meta: { entered: scores.length } });
    return { ok: true, entered: scores.length };
  }

  /** Registrations of the exam's course that this lecturer may mark. */
  private async markable(userId: string, courseId: string, semesterId: string | null) {
    const teaching = await this.teaching(userId, semesterId ? { id: semesterId } : CURRENT_SEMESTER);
    return {
      AND: [registrationsOf(teaching, courseId)],
      ...(semesterId && { semesterId }),
    } satisfies Prisma.StudentEnrollmentWhereInput;
  }

  private async requireOwnStudents(userId: string, courseId: string, semesterId: string, ids: string[]) {
    const unique = [...new Set(ids)];
    const own = await this.prisma.studentEnrollment.findMany({
      where: { ...(await this.markable(userId, courseId, semesterId)), studentProfileId: { in: unique } },
      select: { studentProfileId: true },
    });
    if (new Set(own.map((r) => r.studentProfileId)).size !== unique.length) {
      throw new BadRequestException('One or more students are not in your classes for this course');
    }
  }

  async examRoster(examId: string, userId: string) {
    const exam = await this.prisma.exam.findUnique({
      where: { id: examId },
      include: { course: { select: { id: true, code: true, title: true } } },
    });
    if (!exam) throw new NotFoundException('Exam not found');
    await this.myCourse(userId, exam.courseId);

    const enrollments = await this.prisma.studentEnrollment.findMany({
      where: { ...(await this.markable(userId, exam.courseId, exam.semesterId)), status: 'REGISTERED' },
      include: {
        studentProfile: { include: { user: { select: { id: true, firstName: true, lastName: true } } } },
      },
      orderBy: { enrolledAt: 'asc' },
    });
    const marks = await this.prisma.examMark.findMany({
      where: { examId },
      select: { studentProfileId: true, score: true, remarks: true },
    });
    const markByStudent = new Map(marks.map((m) => [m.studentProfileId, m]));
    return {
      exam: { id: exam.id, title: exam.title, type: exam.type, maxMarks: exam.maxMarks },
      course: exam.course,
      roster: enrollments.map((e) => ({
        studentProfileId: e.studentProfileId,
        studentId: e.studentProfile.studentId,
        name: `${e.studentProfile.user.firstName} ${e.studentProfile.user.lastName}`,
        score: markByStudent.get(e.studentProfileId)?.score ?? null,
        remarks: markByStudent.get(e.studentProfileId)?.remarks ?? null,
      })),
    };
  }

  async saveMarks(examId: string, dto: SaveMarksPortalDto, userId: string) {
    const exam = await this.prisma.exam.findUnique({ where: { id: examId } });
    if (!exam) throw new NotFoundException('Exam not found');
    await this.myCourse(userId, exam.courseId);

    const rosterIds = new Set(
      (
        await this.prisma.studentEnrollment.findMany({
          where: { ...(await this.markable(userId, exam.courseId, exam.semesterId)), status: 'REGISTERED' },
          select: { studentProfileId: true },
        })
      ).map((r) => r.studentProfileId),
    );
    if (dto.marks.some((m) => !rosterIds.has(m.studentProfileId))) {
      throw new BadRequestException('One or more students are not enrolled in the exam course');
    }
    if (dto.marks.some((m) => m.score !== undefined && m.score > exam.maxMarks)) {
      throw new BadRequestException(`Score cannot exceed max marks (${exam.maxMarks})`);
    }

    if (
      exam.type === 'CONTINUOUS_ASSESSMENT' &&
      exam.semesterId &&
      (await this.prisma.assessmentItem.count({ where: { courseId: exam.courseId, semesterId: exam.semesterId } }))
    ) {
      throw new BadRequestException('Enter points for each assessment item; the total is worked out for you');
    }

    const locked = exam.semesterId
      ? await this.prisma.assessmentGrade.count({
          where: {
            courseId: exam.courseId,
            semesterId: exam.semesterId,
            studentProfileId: { in: dto.marks.map((m) => m.studentProfileId) },
            status: { not: 'DRAFT' },
          },
        })
      : 0;
    if (locked) throw new BadRequestException('Results have been submitted, so these marks can no longer change');

    let entered = 0;
    for (const m of dto.marks) {
      await this.prisma.examMark.upsert({
        where: { examId_studentProfileId: { examId, studentProfileId: m.studentProfileId } },
        update: { score: m.score, remarks: m.remarks, enteredBy: userId },
        create: { examId, studentProfileId: m.studentProfileId, score: m.score, remarks: m.remarks, enteredBy: userId },
      });
      entered++;
    }

    // Mid-term / CAT / attendance marks are released to students immediately.
    // Final exams stay under review until the administration releases them.
    const isFinal = exam.type === 'FINAL';
    if (!isFinal && !exam.released) {
      await this.prisma.exam.update({
        where: { id: examId },
        data: { released: true, releasedAt: new Date(), releasedBy: userId, status: 'COMPLETED' },
      });
    } else if (isFinal && exam.status === 'DRAFT') {
      await this.prisma.exam.update({ where: { id: examId }, data: { status: 'IN_PROGRESS' } });
    }

    if (exam.semesterId) {
      await recompute(this.prisma, exam.courseId, exam.semesterId, dto.marks.map((m) => m.studentProfileId));
    }

    await this.audit.record({ userId, action: 'exams.enter-marks', entityType: 'Exam', entityId: examId, meta: { entered, released: !isFinal } });
    return { ok: true, entered, released: !isFinal };
  }

  // ------------------------------------------------------- Student progress
  async progress(courseId: string, userId: string) {
    const course = await this.myCourse(userId, courseId);

    const enrollments = await this.prisma.studentEnrollment.findMany({
      where: { ...(await this.taught(userId, courseId)), status: 'REGISTERED' },
      include: {
        studentProfile: {
          include: {
            user: { select: { id: true, firstName: true, lastName: true } },
          },
        },
      },
      orderBy: { enrolledAt: 'asc' },
    });

    const [attendanceRows, assignmentRows, resultRows] = await Promise.all([
      this.prisma.attendanceRecord.findMany({ where: { courseId } }),
      this.prisma.assignment.findMany({
        where: { courseId },
        include: { submissions: { select: { status: true, grade: true, studentProfileId: true } } },
      }),
      this.prisma.assessmentGrade.findMany({
        where: { courseId, status: 'PUBLISHED' },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    const resultByStudent = new Map(resultRows.map((r) => [r.studentProfileId, r]));

    const rows = enrollments.map((e) => {
      const att = attendanceRows.filter((r) => r.studentProfileId === e.studentProfileId);
      const total = att.length;
      const present = att.filter((r) => r.status === 'PRESENT').length;
      const late = att.filter((r) => r.status === 'LATE').length;

      const submissionGrades: number[] = [];
      for (const a of assignmentRows) {
        const sub = a.submissions.find((s) => s.studentProfileId === e.studentProfileId);
        if (sub?.grade !== null && sub?.grade !== undefined) submissionGrades.push(sub.grade / a.maxMarks);
      }
      const assignmentAvg = submissionGrades.length
        ? Math.round((submissionGrades.reduce((x, y) => x + y, 0) / submissionGrades.length) * 100)
        : null;

      const result = resultByStudent.get(e.studentProfileId);
      return {
        studentProfileId: e.studentProfileId,
        studentId: e.studentProfile.studentId,
        name: `${e.studentProfile.user.firstName} ${e.studentProfile.user.lastName}`,
        attendance: { total, present, late, rate: total ? Math.round((present + late * 0.5) / total * 100) : null },
        assignmentAvg,
        result: result ? { score: result.total, grade: result.grade, points: result.points } : null,
      };
    });

    return {
      course: { id: course.id, code: course.code, title: course.title },
      students: rows,
    };
  }

  // --------------------------------------------------------------- Messaging
  async messages(userId: string) {
    await this.userFor(userId);
    const messages = await this.prisma.message.findMany({
      where: { senderId: userId },
      include: { studentProfile: { include: { user: { select: { firstName: true, lastName: true } } } } },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    const byStudent = new Map<string, typeof messages>();
    for (const m of messages) {
      if (!byStudent.has(m.studentProfileId)) byStudent.set(m.studentProfileId, []);
      byStudent.get(m.studentProfileId)!.push(m);
    }
    const conversations = [...byStudent.entries()].map(([studentProfileId, msgs]) => {
      const last = msgs[0];
      return {
        studentProfileId,
        studentId: last.studentProfile.studentId,
        name: `${last.studentProfile.user.firstName} ${last.studentProfile.user.lastName}`,
        lastMessage: last.body,
        messageCount: msgs.length,
        unread: msgs.filter((m) => m.readAt === null).length,
        lastAt: last.createdAt,
      };
    });
    return { conversations };
  }

  async thread(studentProfileId: string, userId: string) {
    await this.userFor(userId);
    const profile = await this.prisma.studentProfile.findUnique({
      where: { id: studentProfileId },
      include: { user: { select: { firstName: true, lastName: true } } },
    });
    if (!profile) throw new NotFoundException('Student not found');
    const messages = await this.prisma.message.findMany({
      where: { senderId: userId, studentProfileId },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return {
      student: { studentProfileId: profile.id, studentId: profile.studentId, name: `${profile.user.firstName} ${profile.user.lastName}` },
      messages: messages.map((m) => ({
        id: m.id,
        subject: m.subject,
        body: m.body,
        readAt: m.readAt,
        createdAt: m.createdAt,
      })),
    };
  }

  async sendMessage(dto: SendMessageDto, userId: string) {
    const sender = await this.userFor(userId);
    let studentIds: string[];
    if (dto.studentProfileId) {
      const profile = await this.prisma.studentProfile.findUnique({ where: { id: dto.studentProfileId } });
      if (!profile) throw new NotFoundException('Student not found');
      studentIds = [profile.id];
    } else if (dto.courseId || dto.semesterId) {
      // Group message: every student registered in the lecturer's course(s) this semester.
      const courseIds = await this.myCourseIds(userId);
      if (dto.courseId && !courseIds.includes(dto.courseId)) {
        throw new NotFoundException('Course not found for this lecturer');
      }
      const rows = await this.prisma.studentEnrollment.findMany({
        where: {
          ...(await this.taught(userId, dto.courseId)),
          status: 'REGISTERED',
          ...(dto.semesterId ? { semesterId: dto.semesterId } : {}),
        },
        select: { studentProfileId: true },
      });
      studentIds = [...new Set(rows.map((r) => r.studentProfileId))];
      if (!studentIds.length) throw new BadRequestException('There are no registered students to message');
    } else {
      throw new BadRequestException('Choose a student, a course or a semester to message');
    }

    const title = dto.subject?.trim() || `Message from ${sender.firstName} ${sender.lastName}`;
    await this.prisma.$transaction([
      this.prisma.message.createMany({
        data: studentIds.map((studentProfileId) => ({
          senderId: userId,
          studentProfileId,
          subject: dto.subject,
          body: dto.body,
        })),
      }),
      // Students have no inbox of their own, so the message also shows in their notifications.
      this.prisma.studentNotification.createMany({
        data: studentIds.map((studentProfileId) => ({ studentProfileId, title, message: dto.body })),
      }),
    ]);
    await this.audit.record({
      userId,
      action: 'message.send',
      entityType: dto.studentProfileId ? 'StudentProfile' : 'Course',
      entityId: dto.studentProfileId ?? dto.courseId ?? dto.semesterId ?? '',
      meta: { sender: `${sender.firstName} ${sender.lastName}`, recipients: studentIds.length },
    });
    return { sent: studentIds.length };
  }

  async dashboardRecipients(userId: string) {
    const enrollments = await this.prisma.studentEnrollment.findMany({
      where: { ...(await this.taught(userId)), status: 'REGISTERED' },
      include: {
        course: { select: { id: true, code: true } },
        studentProfile: { include: { user: { select: { firstName: true, lastName: true } } } },
      },
      orderBy: [{ course: { code: 'asc' } }, { studentProfile: { user: { lastName: 'asc' } } }],
    });
    const byCourse = new Map<string, typeof enrollments>();
    for (const e of enrollments) {
      if (!byCourse.has(e.courseId)) byCourse.set(e.courseId, []);
      byCourse.get(e.courseId)!.push(e);
    }
    const seen = new Set<string>();
    const flat = enrollments.filter((e) => {
      if (seen.has(e.studentProfileId)) return false;
      seen.add(e.studentProfileId);
      return true;
    });
    return {
      courses: [...byCourse.entries()].map(([courseId, rows]) => ({
        courseId,
        code: rows[0].course.code,
        students: rows.map((r) => ({
          studentProfileId: r.studentProfileId,
          studentId: r.studentProfile.studentId,
          name: `${r.studentProfile.user.firstName} ${r.studentProfile.user.lastName}`,
        })),
      })),
      students: flat.map((e) => ({
        studentProfileId: e.studentProfileId,
        studentId: e.studentProfile.studentId,
        name: `${e.studentProfile.user.firstName} ${e.studentProfile.user.lastName}`,
      })),
    };
  }
}