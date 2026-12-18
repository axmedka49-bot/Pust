import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { StudentStandingService } from '../students/student-standing.service';

const MONTH_FMT = new Intl.DateTimeFormat('en-US', { month: 'short', year: '2-digit' });

function pct(part: number, total: number): number {
  return total === 0 ? 0 : Number(((part / total) * 100).toFixed(1));
}

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly standing: StudentStandingService,
  ) {}

  // ---------------------------------------------------------------- Admissions

  async admissionsReport() {
    const all = await this.prisma.admissionApplication.findMany({
      select: {
        status: true,
        source: true,
        campusId: true,
        program: { select: { name: true } },
        createdAt: true,
      },
    });

    const total = all.length;
    const byStatus = countBy(all, (r) => r.status);
    const bySource = countBy(all, (r) => r.source);
    const byCampus = countBy(all, (r) => r.campusId ?? 'No campus');
    const byProgram = countBy(all, (r) => r.program?.name ?? 'Unassigned');
    const byMonth = countBy(all, (r) => MONTH_FMT.format(r.createdAt), true);

    const decisioned = ['APPROVED', 'REJECTED', 'ENROLLED', 'WITHDRAWN'] as const;
    const approved = all.filter((r) => ['APPROVED', 'ENROLLED'].includes(r.status));
    const enrolled = all.filter((r) => r.status === 'ENROLLED');
    const decisionedCount = all.filter((r) =>
      (decisioned as readonly string[]).includes(r.status),
    ).length;

    return {
      total,
      pending: byStatus['PENDING'] ?? 0,
      reviewing: byStatus['REVIEWING'] ?? 0,
      approved: byStatus['APPROVED'] ?? 0,
      enrolled: byStatus['ENROLLED'] ?? 0,
      rejected: byStatus['REJECTED'] ?? 0,
      withdrawn: byStatus['WITHDRAWN'] ?? 0,
      decisionRate: pct(decisionedCount, total),
      approvalRate: pct(approved.length, total),
      conversionRate: pct(enrolled.length, total),
      byStatus: toRows(byStatus, 'status'),
      bySource: toRows(bySource, 'source'),
      byCampus: toRows(byCampus, 'campus'),
      byProgram: toRows(byProgram, 'program'),
      byMonth: toRows(byMonth, 'month'),
    };
  }

  // ----------------------------------------------------------------- Students

  async studentsReport() {
    const all = await this.prisma.studentProfile.findMany({
      select: {
        id: true,
        status: true,
        gender: true,
        intakeYear: true,
        campus: { select: { name: true } },
        academicProgram: { select: { name: true } },
      },
    });

    const standingMap = await this.standing.standingMap(all.map((s) => s.id));

    const total = all.length;
    const active = all.filter((s) => s.status === 'ACTIVE').length;
    const byStatus = countBy(all, (s) => s.status);
    const byGender = countBy(all, (s) => titleCase(s.gender));
    const byYear = countBy(all, (s) => {
      const standing = standingMap.get(s.id);
      return standing ? `Year ${standing.year} (${standing.label})` : 'Unknown';
    });
    const byCampus = countBy(all, (s) => s.campus?.name ?? 'No campus');
    const byProgram = countBy(all, (s) => s.academicProgram?.name ?? 'Unassigned');
    const byIntake = countBy(all, (s) => s.intakeYear ?? 'Unknown');

    return {
      total,
      active,
      inactivePct: pct(total - active, total),
      byStatus: toRows(byStatus, 'status'),
      byGender: toRows(byGender, 'gender'),
      byYearOfStudy: toRows(byYear, 'year'),
      byCampus: toRows(byCampus, 'campus'),
      byProgram: toRows(byProgram, 'program'),
      byIntake: toRows(byIntake, 'year'),
    };
  }

  // ---------------------------------------------------------------- Attendance

  async attendanceReport() {
    const all = await this.prisma.attendanceRecord.findMany({
      select: {
        status: true,
        date: true,
        course: { select: { code: true, title: true } },
        studentProfile: { select: { academicProgram: { select: { name: true } } } },
      },
    });

    const total = all.length;
    const byStatus = countBy(all, (r) => r.status);
    const present = byStatus['PRESENT'] ?? 0;
    const late = byStatus['LATE'] ?? 0;
    const absent = byStatus['ABSENT'] ?? 0;
    const excused = byStatus['EXCUSED'] ?? 0;

    const perCourse = new Map<string, { course: string; counts: Record<string, number> }>();
    for (const r of all) {
      const key = `${r.course.code} ${r.course.title}`;
      const entry = perCourse.get(key) ?? { course: r.course.code, counts: { PRESENT: 0, LATE: 0, ABSENT: 0, EXCUSED: 0 } };
      entry.counts[r.status]++;
      perCourse.set(key, entry);
    }
    const byCourse = Array.from(perCourse.values())
      .map((e) => {
        const n = e.counts.PRESENT + e.counts.LATE + e.counts.ABSENT + e.counts.EXCUSED;
        return { course: e.course, ...e.counts, total: n, presentPct: pct(e.counts.PRESENT + e.counts.LATE, n) };
      })
      .sort((a, b) => b.total - a.total);

    const perProgram = new Map<string, { name: string; total: number; present: number }>();
    for (const r of all) {
      const name = r.studentProfile.academicProgram?.name ?? 'Unassigned';
      const entry = perProgram.get(name) ?? { name, total: 0, present: 0 };
      entry.total++;
      if (r.status === 'PRESENT' || r.status === 'LATE') entry.present++;
      perProgram.set(name, entry);
    }
    const byProgram = Array.from(perProgram.values())
      .map((e) => ({ program: e.name, total: e.total, presentPct: pct(e.present, e.total) }))
      .sort((a, b) => b.total - a.total);

    const byMonth = new Map<string, { present: number; total: number }>();
    for (const r of all) {
      const label = MONTH_FMT.format(r.date);
      const entry = byMonth.get(label) ?? { present: 0, total: 0 };
      entry.total++;
      if (r.status === 'PRESENT' || r.status === 'LATE') entry.present++;
      byMonth.set(label, entry);
    }
    const monthly = Array.from(byMonth.entries())
      .map(([label, e]) => ({ label, presentPct: pct(e.present, e.total) }))
      .sort((a, b) => byMonthKey(a.label) - byMonthKey(b.label));

    return {
      total,
      present,
      late,
      absent,
      excused,
      presentPct: pct(present + late, total),
      byStatus: toRows(byStatus),
      byCourse,
      byProgram,
      monthly,
    };
  }

  // ------------------------------------------------------------------- Finance

  async financeReport() {
    const invoices = await this.prisma.invoice.findMany({
      select: { amount: true, paidAmount: true, status: true, feeType: true },
    });

    const totalBilled = sum(invoices.map((i) => i.amount));
    const totalCollected = sum(invoices.map((i) => i.paidAmount));
    const totalOutstanding = Math.max(0, totalBilled - totalCollected);
    const byStatus = countBy(invoices, (i) => i.status);
    const collectionRate = pct(totalCollected, totalBilled);

    const perType = new Map<string, { billed: number; collected: number }>();
    for (const i of invoices) {
      const key = titleCase(i.feeType ?? 'OTHER');
      const entry = perType.get(key) ?? { billed: 0, collected: 0 };
      entry.billed += i.amount;
      entry.collected += i.paidAmount;
      perType.set(key, entry);
    }
    const byFeeType = Array.from(perType.entries()).map(([feeType, e]) => ({
      feeType,
      billed: round2(e.billed),
      collected: round2(e.collected),
      outstanding: round2(Math.max(0, e.billed - e.collected)),
    }));

    return {
      totalBilled: round2(totalBilled),
      totalCollected: round2(totalCollected),
      totalOutstanding: round2(totalOutstanding),
      totalInvoices: invoices.length,
      paidCount: byStatus['PAID'] ?? 0,
      partialCount: byStatus['PARTIALLY_PAID'] ?? 0,
      pendingCount: byStatus['PENDING'] ?? 0,
      overdueCount: byStatus['OVERDUE'] ?? 0,
      collectionRate,
      byFeeType,
      byStatus: toRows(byStatus, 'status', 'invoices'),
    };
  }

  // ------------------------------------------------------------------------ HR

  async hrReport() {
    const [employees, contracts, leaveRequests, leaveBalances, reviews, postings, applications] =
      await Promise.all([
        this.prisma.employee.findMany({
          select: { department: true, employmentType: true, active: true },
        }),
        this.prisma.contract.groupBy({ by: ['status'], _count: { _all: true } }),
        this.prisma.leaveRequest.groupBy({
          by: ['status', 'type'],
          _count: { _all: true },
          _sum: { days: true },
        }),
        this.prisma.leaveBalance.findMany({ select: { type: true, used: true } }),
        this.prisma.performanceReview.findMany({ select: { rating: true, score: true } }),
        this.prisma.jobPosting.count(),
        this.prisma.jobApplication.groupBy({ by: ['status'], _count: { _all: true } }),
      ]);

    const totalEmployees = employees.length;
    const activeEmployees = employees.filter((e) => e.active).length;
    const byDepartment = countBy(employees, (e) => e.department ?? 'Unassigned');
    const byEmploymentType = countBy(employees, (e) =>
      titleCase(e.employmentType.replace(/_/g, ' ')),
    );

    const contractsByStatus = fromGroupBy(contracts, 'status');
    const leaveByStatus = new Map<string, { count: number; days: number }>();
    const leaveByType = new Map<string, { count: number; days: number }>();
    for (const g of leaveRequests) {
      const s = leaveByStatus.get(g.status) ?? { count: 0, days: 0 };
      s.count += g._count._all;
      s.days += g._sum.days ?? 0;
      leaveByStatus.set(g.status, s);
      const t = leaveByType.get(g.type) ?? { count: 0, days: 0 };
      t.count += g._count._all;
      t.days += g._sum.days ?? 0;
      leaveByType.set(g.type, t);
    }

    const leaveDaysUsed = sum(leaveBalances.map((l) => l.used));
    const leaveApprovedDays = leaveByStatus.get('APPROVED')?.days ?? 0;

    const scored = reviews.filter((r) => r.score != null);
    const avgPerformanceScore = scored.length
      ? Number((scored.reduce((a, r) => a + (r.score ?? 0), 0) / scored.length).toFixed(1))
      : 0;
    const performanceByRating = countBy(reviews, (r) => titleCase(r.rating.replace(/_/g, ' ')));

    const applicationFunnel = fromGroupBy(applications, 'status');
    const hired = applicationFunnel['HIRED'] ?? 0;

    return {
      totalEmployees,
      activeEmployees,
      attritionHint: totalEmployees ? pct(totalEmployees - activeEmployees, totalEmployees) : 0,
      byDepartment: toRows(byDepartment, 'department'),
      byEmploymentType: toRows(byEmploymentType, 'type'),
      contracts: toRows(contractsByStatus, 'status', 'contracts'),
      leaveByStatus: toRowsObj(leaveByStatus, 'status', ['count', 'days']),
      leaveByType: toRowsObj(leaveByType, 'type', ['count', 'days']),
      leaveDaysUsed: Number(leaveDaysUsed.toFixed(1)),
      leaveApprovedDays: Number(leaveApprovedDays.toFixed(1)),
      avgPerformanceScore,
      performanceByRating: toRows(performanceByRating, 'rating'),
      recruitment: {
        jobPostings: postings,
        applications: applications.reduce((a, g) => a + g._count._all, 0),
        hired,
        funnel: toRows(applicationFunnel, 'status', 'applications'),
      },
    };
  }

  // ------------------------------------------------------------------ Academics

  async academicsReport() {
    const grades = await this.prisma.assessmentGrade.findMany({
      where: { status: 'PUBLISHED' },
      select: {
        total: true,
        grade: true,
        points: true,
        course: { select: { code: true, title: true } },
        studentProfile: {
          select: {
            id: true,
            academicProgram: { select: { name: true } },
          },
        },
      },
    });

    const standingMap = await this.standing.standingMap(
      [...new Set(grades.map((g) => g.studentProfile.id))],
    );

    const total = grades.length;
    const passed = grades.filter((g) => g.points > 0);
    const passRate = pct(passed.length, total);
    const avgScore = grades.length
      ? Number((grades.reduce((a, g) => a + g.total, 0) / grades.length).toFixed(1))
      : 0;
    const avgPoints = grades.length
      ? Number((grades.reduce((a, g) => a + g.points, 0) / grades.length).toFixed(2))
      : 0;

    const gradeDistribution = countBy(grades, (g) => g.grade ?? 'N/A');

    const byCourse = new Map<string, { code: string; count: number; scoreSum: number; passed: number }>();
    for (const g of grades) {
      const key = g.course.code;
      const entry = byCourse.get(key) ?? { code: key, count: 0, scoreSum: 0, passed: 0 };
      entry.count++;
      entry.scoreSum += g.total;
      if (g.points > 0) entry.passed++;
      byCourse.set(key, entry);
    }
    const byCourseRows = Array.from(byCourse.values())
      .map((e) => ({
        course: e.code,
        count: e.count,
        avgScore: round1(e.scoreSum / e.count),
        passRate: pct(e.passed, e.count),
      }))
      .sort((a, b) => b.count - a.count);

    const byProgram = new Map<string, { name: string; count: number; pointsSum: number }>();
    const byYear = new Map<string, { year: string; count: number; pointsSum: number }>();
    for (const g of grades) {
      const prog = byProgram.get(g.studentProfile.academicProgram?.name ?? 'Unassigned') ?? {
        name: g.studentProfile.academicProgram?.name ?? 'Unassigned',
        count: 0,
        pointsSum: 0,
      };
      prog.count++;
      prog.pointsSum += g.points;
      byProgram.set(prog.name, prog);

      const standing = standingMap.get(g.studentProfile.id);
      const year = standing ? `Year ${standing.year} (${standing.label})` : 'Unknown';
      const y = byYear.get(year) ?? { year, count: 0, pointsSum: 0 };
      y.count++;
      y.pointsSum += g.points;
      byYear.set(year, y);
    }
    const byProgramRows = Array.from(byProgram.values())
      .map((e) => ({ program: e.name, count: e.count, avgPoints: round2(e.pointsSum / e.count) }))
      .sort((a, b) => b.count - a.count);
    const byYearRows = Array.from(byYear.values())
      .map((e) => ({ year: e.year, count: e.count, avgPoints: round2(e.pointsSum / e.count) }))
      .sort((a, b) => yearKey(a.year) - yearKey(b.year));

    return {
      total,
      passRate,
      avgScore,
      avgPoints,
      gradeDistribution: toRows(gradeDistribution, 'grade'),
      byCourse: byCourseRows,
      byProgram: byProgramRows,
      byYearOfStudy: byYearRows,
    };
  }

  // ------------------------------------------------------------------- Revenue

  async revenueReport() {
    const [invoices, payments] = await Promise.all([
      this.prisma.invoice.findMany({
        select: { amount: true, paidAmount: true, feeType: true, dueDate: true, createdAt: true },
      }),
      this.prisma.payment.findMany({ select: { amount: true, paidAt: true } }),
    ]);

    const totalBilled = sum(invoices.map((i) => i.amount));
    const totalCollected = sum(payments.map((p) => p.amount));
    const totalOutstanding = Math.max(0, totalBilled - totalCollected);

    const perType = new Map<string, { billed: number; collected: number }>();
    for (const i of invoices) {
      const key = titleCase(i.feeType ?? 'OTHER');
      const entry = perType.get(key) ?? { billed: 0, collected: 0 };
      entry.billed += i.amount;
      entry.collected += i.paidAmount;
      perType.set(key, entry);
    }
    const byFeeType = Array.from(perType.entries()).map(([feeType, e]) => ({
      feeType,
      billed: round2(e.billed),
      collected: round2(e.collected),
    }));

    const byMonth = new Map<string, { billed: number; collected: number }>();
    for (const i of invoices) {
      const label = MONTH_FMT.format(i.createdAt);
      const entry = byMonth.get(label) ?? { billed: 0, collected: 0 };
      entry.billed += i.amount;
      entry.collected += i.paidAmount;
      byMonth.set(label, entry);
    }
    for (const p of payments) {
      const label = MONTH_FMT.format(p.paidAt);
      const entry = byMonth.get(label) ?? { billed: 0, collected: 0 };
      entry.collected += p.amount;
      byMonth.set(label, entry);
    }
    const monthly = Array.from(byMonth.entries())
      .map(([label, e]) => ({
        label,
        billed: round2(e.billed),
        collected: round2(e.collected),
      }))
      .sort((a, b) => byMonthKey(a.label) - byMonthKey(b.label));

    // Outstanding aging buckets based on invoice dueDate.
    const now = Date.now();
    const buckets = ['Current', '30-60 days', '60-90 days', '90+ days'];
    const aging = Array.from({ length: 4 }, () => ({ bucket: '', amount: 0 }));
    aging[0].bucket = buckets[0];
    aging[1].bucket = buckets[1];
    aging[2].bucket = buckets[2];
    aging[3].bucket = buckets[3];
    for (const i of invoices) {
      const outstanding = Math.max(0, i.amount - i.paidAmount);
      if (outstanding <= 0) continue;
      const days = i.dueDate ? Math.max(0, Math.floor((now - i.dueDate.getTime()) / 86400000)) : 0;
      const idx = days >= 90 ? 3 : days >= 60 ? 2 : days >= 30 ? 1 : 0;
      aging[idx].amount += outstanding;
    }
    const outstandingAging = aging.map((a) => ({ bucket: a.bucket, amount: round2(a.amount) }));

    return {
      totalBilled: round2(totalBilled),
      totalCollected: round2(totalCollected),
      totalOutstanding: round2(totalOutstanding),
      collectionRate: pct(totalCollected, totalBilled),
      totalPayments: payments.filter((p) => p.amount > 0).length,
      byFeeType,
      monthly,
      outstandingAging,
    };
  }

  // ------------------------------------------------------------------- Faculty

  async facultyReport() {
    const courses = await this.prisma.course.findMany({
      where: { active: true, courseAssignments: { some: {} } },
      select: {
        id: true,
        code: true,
        department: true,
        departmentInfo: { select: { name: true } },
        courseAssignments: { select: { lecturer: { select: { id: true, firstName: true, lastName: true } } } },
        _count: { select: { enrollments: true, attendance: true } },
      },
    });

    const courseIds = courses.map((c) => c.id);

    const [courseGrades, courseAttendance] = await Promise.all([
      this.prisma.assessmentGrade.findMany({
        where: { status: 'PUBLISHED', courseId: { in: courseIds } },
        select: { total: true, courseId: true },
      }),
      this.prisma.attendanceRecord.findMany({
        where: { courseId: { in: courseIds } },
        select: { status: true, courseId: true },
      }),
    ]);

    const gradeByCourse = new Map<string, { sum: number; count: number }>();
    for (const g of courseGrades) {
      const e = gradeByCourse.get(g.courseId) ?? { sum: 0, count: 0 };
      e.sum += g.total;
      e.count++;
      gradeByCourse.set(g.courseId, e);
    }
    const attByCourse = new Map<string, { present: number; total: number }>();
    for (const a of courseAttendance) {
      const e = attByCourse.get(a.courseId) ?? { present: 0, total: 0 };
      e.total++;
      if (a.status === 'PRESENT' || a.status === 'LATE') e.present++;
      attByCourse.set(a.courseId, e);
    }

    const perLecturer = new Map<
      string,
      { name: string; department: string; courseCount: number; students: number; scoreSum: number; scoreCount: number; present: number; attTotal: number }
    >();
    // A lecturer can be assigned to the same course in several semesters.
    const taught = courses.flatMap((c) =>
      [...new Map(c.courseAssignments.map((a) => [a.lecturer.id, a.lecturer])).values()].map(
        (lecturer) => ({ ...c, lecturer }),
      ),
    );
    for (const c of taught) {
      const key = c.lecturer.id;
      const entry = perLecturer.get(key) ?? {
        name: `${c.lecturer.firstName} ${c.lecturer.lastName}`,
        department: c.departmentInfo?.name ?? c.department ?? 'Unassigned',
        courseCount: 0,
        students: 0,
        scoreSum: 0,
        scoreCount: 0,
        present: 0,
        attTotal: 0,
      };
      entry.courseCount++;
      entry.students += c._count.enrollments;
      const g = gradeByCourse.get(c.id);
      if (g) {
        entry.scoreSum += g.sum;
        entry.scoreCount += g.count;
      }
      const a = attByCourse.get(c.id);
      if (a) {
        entry.present += a.present;
        entry.attTotal += a.total;
      }
      perLecturer.set(key, entry);
    }

    const lecturers = Array.from(perLecturer.values()).map((e) => ({
      name: e.name,
      department: e.department,
      courseCount: e.courseCount,
      studentCount: e.students,
      avgScore: e.scoreCount ? round1(e.scoreSum / e.scoreCount) : null,
      avgAttendancePct: e.attTotal ? pct(e.present, e.attTotal) : null,
    }));

    const byDepartment = new Map<string, { department: string; lecturers: number; courses: number; scoreSum: number; scoreCount: number; attPresent: number; attTotal: number }>();
    for (const l of lecturers) {
      const e = byDepartment.get(l.department) ?? {
        department: l.department,
        lecturers: 0,
        courses: 0,
        scoreSum: 0,
        scoreCount: 0,
        attPresent: 0,
        attTotal: 0,
      };
      e.lecturers++;
      e.courses += l.courseCount;
      if (l.avgScore != null) {
        e.scoreSum += l.avgScore;
        e.scoreCount++;
      }
      byDepartment.set(l.department, e);
    }
    const byDepartmentRows = Array.from(byDepartment.values()).map((e) => ({
      department: e.department,
      lecturers: e.lecturers,
      courses: e.courses,
      avgScore: e.scoreCount ? round1(e.scoreSum / e.scoreCount) : null,
      attendancePct: e.attTotal ? pct(e.attPresent, e.attTotal) : null,
    }));

    const topByScore = [...lecturers].filter((l) => l.avgScore != null).sort((a, b) => (b.avgScore ?? 0) - (a.avgScore ?? 0)).slice(0, 10);
    const byWorkload = [...lecturers].sort((a, b) => b.studentCount - a.studentCount).slice(0, 10);

    return {
      totalLecturers: perLecturer.size,
      activeCourses: courses.length,
      totalEnrollments: courses.reduce((a, c) => a + c._count.enrollments, 0),
      avgAttendancePct: lecturers.length
        ? round1(lecturers.reduce((a, l) => a + (l.avgAttendancePct ?? 0), 0) / lecturers.length)
        : 0,
      byDepartment: byDepartmentRows,
      topByScore,
      byWorkload,
      lecturers,
    };
  }

  // ------------------------------------------------------------------- Export

  /** Serialize any generated report into tabular "sections" for CSV/XLSX/PDF. */
  buildSections(kind: string, report: Record<string, unknown>): { title: string; rows: (string | number)[][] }[] {
    switch (kind) {
      case 'admissions':
        return this.summarySections(kind, report, ['total', 'pending', 'approved', 'enrolled', 'rejected', 'decisionRate', 'approvalRate', 'conversionRate'], [
          { title: 'By Status', field: 'byStatus', cols: ['status', 'count'] },
          { title: 'By Source', field: 'bySource', cols: ['source', 'count'] },
          { title: 'By Program', field: 'byProgram', cols: ['program', 'count'] },
          { title: 'By Month', field: 'byMonth', cols: ['month', 'count'] },
        ]);
      case 'students':
        return this.summarySections(kind, report, ['total', 'active', 'inactivePct'], [
          { title: 'By Status', field: 'byStatus', cols: ['status', 'count'] },
          { title: 'By Gender', field: 'byGender', cols: ['gender', 'count'] },
          { title: 'By Year of Study', field: 'byYearOfStudy', cols: ['year', 'count'] },
          { title: 'By Program', field: 'byProgram', cols: ['program', 'count'] },
          { title: 'By Intake', field: 'byIntake', cols: ['year', 'count'] },
        ]);
      case 'attendance': {
        const s = this.summarySections(kind, report, ['total', 'present', 'late', 'absent', 'excused', 'presentPct'], [
          { title: 'By Course', field: 'byCourse', cols: ['course', 'PRESENT', 'LATE', 'ABSENT', 'EXCUSED', 'total', 'presentPct'] },
          { title: 'By Program', field: 'byProgram', cols: ['program', 'total', 'presentPct'] },
        ]);
        return s;
      }
      case 'finance':
        return this.summarySections(kind, report, ['totalBilled', 'totalCollected', 'totalOutstanding', 'totalInvoices', 'paidCount', 'partialCount', 'pendingCount', 'overdueCount', 'collectionRate'], [
          { title: 'By Fee Type', field: 'byFeeType', cols: ['feeType', 'billed', 'collected', 'outstanding'] },
        ]);
      case 'revenue':
        return this.summarySections(kind, report, ['totalBilled', 'totalCollected', 'totalOutstanding', 'collectionRate', 'totalPayments'], [
          { title: 'By Fee Type', field: 'byFeeType', cols: ['feeType', 'billed', 'collected'] },
          { title: 'Monthly', field: 'monthly', cols: ['label', 'billed', 'collected'] },
          { title: 'Outstanding Aging', field: 'outstandingAging', cols: ['bucket', 'amount'] },
        ]);
      case 'hr': {
        const rec = report.recruitment as Record<string, number> | undefined;
        const recRows = rec ? [['jobPostings', rec.jobPostings ?? 0], ['applications', rec.applications ?? 0], ['hired', rec.hired ?? 0]] : [];
        const sections = this.summarySections(kind, report, ['totalEmployees', 'activeEmployees', 'leaveDaysUsed', 'leaveApprovedDays', 'avgPerformanceScore'], [
          { title: 'By Department', field: 'byDepartment', cols: ['department', 'count'] },
          { title: 'By Employment Type', field: 'byEmploymentType', cols: ['type', 'count'] },
          { title: 'Contracts', field: 'contracts', cols: ['status', 'contracts'] },
          { title: 'Performance Ratings', field: 'performanceByRating', cols: ['rating', 'count'] },
        ]);
        if (recRows.length) sections.push({ title: 'Recruitment', rows: recRows });
        return sections;
      }
      case 'academics':
        return this.summarySections(kind, report, ['total', 'passRate', 'avgScore', 'avgPoints'], [
          { title: 'Grade Distribution', field: 'gradeDistribution', cols: ['grade', 'count'] },
          { title: 'By Course', field: 'byCourse', cols: ['course', 'count', 'avgScore', 'passRate'] },
          { title: 'By Program', field: 'byProgram', cols: ['program', 'count', 'avgPoints'] },
          { title: 'By Year of Study', field: 'byYearOfStudy', cols: ['year', 'count', 'avgPoints'] },
        ]);
      case 'faculty':
        return this.summarySections(kind, report, ['totalLecturers', 'activeCourses', 'totalEnrollments', 'avgAttendancePct'], [
          { title: 'By Department', field: 'byDepartment', cols: ['department', 'lecturers', 'courses', 'avgScore'] },
          { title: 'Top by Student Score', field: 'topByScore', cols: ['name', 'courseCount', 'studentCount', 'avgScore', 'avgAttendancePct'] },
          { title: 'By Student Load', field: 'byWorkload', cols: ['name', 'courseCount', 'studentCount', 'avgScore', 'avgAttendancePct'] },
        ]);
      default:
        throw new BadRequestException(`Unsupported report type: ${kind}`);
    }
  }

  private summarySections(
    kind: string,
    report: Record<string, unknown>,
    metricFields: string[],
    breakdowns: { title: string; field: string; cols: string[] }[],
  ): { title: string; rows: (string | number)[][] }[] {
    const sections: { title: string; rows: (string | number)[][] }[] = [];
    const summary: (string | number)[][] = [['Metric', 'Value']];
    for (const field of metricFields) {
      summary.push([titleCase(field.replace(/([A-Z])/g, ' $1')), report[field] as string | number]);
    }
    sections.push({ title: `${titleCase(kind)} Summary`, rows: summary });

    for (const b of breakdowns) {
      const data = report[b.field];
      if (!Array.isArray(data)) continue;
      const rows: (string | number)[][] = [b.cols];
      for (const row of data as Record<string, unknown>[]) {
        rows.push(b.cols.map((c) => row[c] as string | number));
      }
      sections.push({ title: b.title, rows });
    }
    return sections;
  }
}

// ---------------------------------------------------------------------- Helpers

function countBy<T>(items: T[], key: (item: T) => string, ordered = false): Record<string, number> {
  const out: Record<string, number> = {};
  for (const item of items) {
    const k = key(item);
    out[k] = (out[k] ?? 0) + 1;
  }
  return out;
}

function toRows(map: Map<string, number> | Record<string, number>, labelKey = 'label', valueKey = 'count') {
  const entries = map instanceof Map ? Array.from(map.entries()) : Object.entries(map);
  return entries.map(([k, v]) => ({ [labelKey]: k, [valueKey]: v }));
}

function toRowsObj(map: Map<string, { count: number; days: number }>, key: string, cols: string[]) {
  return Array.from(map.entries()).map(([k, v]) => {
    const row: Record<string, string | number> = { [key]: k };
    for (const c of cols) row[c] = v[c as keyof typeof v] as number;
    return row;
  });
}

function fromGroupBy<T extends { _count: { _all: number } }>(
  groups: T[],
  key: keyof T & string,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const g of groups) {
    out[String(g[key])] = g._count._all;
  }
  return out;
}

function sum(values: number[]): number {
  return values.reduce((a, b) => a + b, 0);
}

function round2(value: number): number {
  return Number(value.toFixed(2));
}

function round1(value: number): number {
  return Number(value.toFixed(1));
}

function titleCase(value: string): string {
  return value
    .toLowerCase()
    .split('_')
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join(' ');
}

function byMonthKey(label: string): number {
  const d = new Date(`01 ${label}`);
  return Number.isNaN(d.getTime()) ? 0 : d.getFullYear() * 12 + d.getMonth();
}

function yearKey(label: string): number {
  const m = /^Year (\d+)$/.exec(label);
  return m ? Number(m[1]) : 0;
}