import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  bestAttempts,
  gpa,
  gradeBands,
  outstandingResults,
  publishedResults,
  round2,
} from '../academics/results.util';
import { ReportTable } from './reports-export.service';
import { studentsOf } from '../authorization/access-control.service';

export interface ReportFilters {
  semesterId?: string;
  programId?: string;
  batchId?: string;
  /** Set for a Dean or Head of Department: only their departments' students are listed. */
  departments?: string[] | null;
}

export const ACADEMIC_REPORTS = [
  'enrolment',
  'semester-results',
  'course-results',
  'carryovers',
  'progression',
  'batches',
] as const;
export type AcademicReport = (typeof ACADEMIC_REPORTS)[number];

const person = { select: { firstName: true, lastName: true } } as const;
const fullName = (u: { firstName: string; lastName: string }) => `${u.firstName} ${u.lastName}`;
const words = (value: string) => value.charAt(0) + value.slice(1).toLowerCase().replace(/_/g, ' ');
const byId = <T extends { studentProfileId: string }>(rows: T[]) => {
  const map = new Map<string, T[]>();
  for (const row of rows) {
    const list = map.get(row.studentProfileId);
    if (list) list.push(row);
    else map.set(row.studentProfileId, [row]);
  }
  return map;
};

/**
 * Lists of students and results. Only published results are counted. Program and
 * batch filters follow where each student is now.
 */
@Injectable()
export class AcademicReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async report(name: string, filters: ReportFilters): Promise<ReportTable> {
    switch (name as AcademicReport) {
      case 'enrolment':
        return this.enrolment(filters);
      case 'semester-results':
        return this.semesterResults(filters);
      case 'course-results':
        return this.courseResults(filters);
      case 'carryovers':
        return this.carryovers(filters);
      case 'progression':
        return this.progression(filters);
      case 'batches':
        return this.batches(filters);
      default:
        throw new NotFoundException('Unknown report');
    }
  }

  /** The semesters, programs and batches to choose from, within the user's area. */
  async options(departments: string[] | null) {
    const program = departments ? { departmentId: { in: departments } } : {};
    const [semesters, programs, batches] = await Promise.all([
      this.prisma.semester.findMany({ select: { id: true, name: true, status: true }, orderBy: { startDate: 'desc' } }),
      this.prisma.program.findMany({ where: program, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
      this.prisma.batch.findMany({
        where: { program },
        select: { id: true, code: true, programId: true },
        orderBy: { code: 'asc' },
      }),
    ]);
    return { semesters, programs, batches };
  }

  private async enrolment(filters: ReportFilters): Promise<ReportTable> {
    const semester = await this.semester(filters);
    const rows = await this.prisma.semesterEnrollment.findMany({
      where: { semesterId: semester.id, studentProfile: this.students(filters) },
      include: {
        studentProfile: {
          select: { studentId: true, user: person, academicProgram: { select: { code: true } } },
        },
      },
      orderBy: { studentProfile: { studentId: 'asc' } },
    });
    return {
      title: 'Semester enrolment',
      subtitle: await this.subtitle(filters, semester.name),
      columns: ['Student ID', 'Name', 'Program', 'Batch', 'Section', 'Program semester', 'Status'],
      rows: rows.map((r) => [
        r.studentProfile.studentId,
        fullName(r.studentProfile.user),
        r.studentProfile.academicProgram?.code ?? '',
        r.batchName ?? '',
        r.sectionName ?? '',
        r.semesterNumber ?? '',
        words(r.status),
      ]),
    };
  }

  private async semesterResults(filters: ReportFilters): Promise<ReportTable> {
    const semester = await this.semester(filters);
    const students = await this.prisma.studentProfile.findMany({
      where: { ...this.students(filters), grades: { some: { semesterId: semester.id, status: 'PUBLISHED' } } },
      select: { id: true, studentId: true, user: person, academicProgram: { select: { code: true } } },
      orderBy: { studentId: 'asc' },
    });
    const results = byId(await publishedResults(this.prisma, students.map((s) => s.id)));
    return {
      title: 'Semester results',
      subtitle: await this.subtitle(filters, semester.name),
      columns: ['Student ID', 'Name', 'Program', 'Results (course: score grade)', 'Passed', 'Failed', 'Semester GPA', 'CGPA to date'],
      rows: students.map((s) => {
        const all = results.get(s.id) ?? [];
        const term = all.filter((r) => r.semesterId === semester.id);
        return [
          s.studentId,
          fullName(s.user),
          s.academicProgram?.code ?? '',
          term.map((r) => `${r.course.code}: ${r.score} ${r.grade ?? ''}`).join(', '),
          term.filter((r) => r.passed).length,
          term.filter((r) => !r.passed).length,
          gpa(term) ?? '',
          gpa(bestAttempts(all)) ?? '',
        ];
      }),
    };
  }

  private async courseResults(filters: ReportFilters): Promise<ReportTable> {
    const semester = await this.semester(filters);
    const [grades, bands] = await Promise.all([
      this.prisma.assessmentGrade.findMany({
        where: { semesterId: semester.id, status: 'PUBLISHED', studentProfile: this.students(filters) },
        select: { total: true, grade: true, points: true, course: { select: { code: true, title: true } } },
        orderBy: { course: { code: 'asc' } },
      }),
      gradeBands(this.prisma),
    ]);
    const courses = new Map<string, typeof grades>();
    for (const g of grades) courses.set(g.course.code, [...(courses.get(g.course.code) ?? []), g]);
    return {
      title: 'Course results',
      subtitle: await this.subtitle(filters, semester.name),
      columns: ['Code', 'Course', 'Students', 'Passed', 'Failed', 'Pass %', 'Average', 'Highest', 'Lowest', ...bands.map((b) => b.letter)],
      rows: [...courses].map(([code, list]) => {
        const passed = list.filter((g) => g.points > 0).length;
        const totals = list.map((g) => g.total);
        return [
          code,
          list[0].course.title,
          list.length,
          passed,
          list.length - passed,
          round2((passed / list.length) * 100),
          round2(totals.reduce((n, t) => n + t, 0) / list.length),
          Math.max(...totals),
          Math.min(...totals),
          ...bands.map((b) => list.filter((g) => g.grade === b.letter).length),
        ];
      }),
    };
  }

  private async carryovers(filters: ReportFilters): Promise<ReportTable> {
    const students = await this.prisma.studentProfile.findMany({
      where: { ...this.students(filters), grades: { some: { status: 'PUBLISHED', points: { lte: 0 } } } },
      select: { id: true, studentId: true, user: person, academicProgram: { select: { code: true } } },
      orderBy: { studentId: 'asc' },
    });
    const ids = students.map((s) => s.id);
    const [published, equivalencies, open] = await Promise.all([
      publishedResults(this.prisma, ids),
      this.prisma.courseEquivalency.findMany(),
      this.prisma.studentEnrollment.findMany({
        where: { studentProfileId: { in: ids }, status: 'REGISTERED', attemptType: { not: 'REGULAR' } },
        select: { studentProfileId: true, courseId: true, replacesCourseId: true },
      }),
    ]);
    const results = byId(published);
    return {
      title: 'Outstanding failed courses',
      subtitle: await this.subtitle(filters),
      columns: ['Student ID', 'Name', 'Program', 'Code', 'Course', 'Failed in', 'Score', 'Grade', 'Registered again'],
      rows: students.flatMap((s) =>
        outstandingResults(results.get(s.id) ?? [], equivalencies).map((r) => [
          s.studentId,
          fullName(s.user),
          s.academicProgram?.code ?? '',
          r.course.code,
          r.course.title,
          r.semester ?? '',
          r.score,
          r.grade ?? '',
          open.some((o) => o.studentProfileId === s.id && (o.replacesCourseId ?? o.courseId) === r.courseId) ? 'Yes' : 'No',
        ]),
      ),
    };
  }

  private async progression(filters: ReportFilters): Promise<ReportTable> {
    const semester = await this.semester(filters);
    const entries = await this.prisma.studentProgression.findMany({
      where: { active: true, run: { fromSemesterId: semester.id }, studentProfile: this.students(filters) },
      include: {
        run: { select: { status: true } },
        studentProfile: {
          select: { studentId: true, user: person, academicProgram: { select: { code: true } } },
        },
      },
      orderBy: { studentProfile: { studentId: 'asc' } },
    });
    return {
      title: 'Progression decisions',
      subtitle: await this.subtitle(filters, semester.name),
      columns: ['Student ID', 'Name', 'Program', 'Program semester', 'Semester GPA', 'CGPA', 'Credits', 'Outstanding', 'Decision', 'Override reason', 'Run'],
      rows: entries.map((e) => [
        e.studentProfile.studentId,
        fullName(e.studentProfile.user),
        e.studentProfile.academicProgram?.code ?? '',
        e.semesterNumber,
        e.semesterGpa ?? '',
        e.cgpa ?? '',
        e.creditsEarned,
        e.failedCourses.join(', '),
        words(e.decision),
        e.overrideReason ?? '',
        words(e.run.status),
      ]),
    };
  }

  private async batches(filters: ReportFilters): Promise<ReportTable> {
    const batches = await this.prisma.batch.findMany({
      where: {
        id: filters.batchId,
        programId: filters.programId,
        ...(filters.departments && { program: { departmentId: { in: filters.departments } } }),
      },
      include: {
        program: { select: { code: true } },
        students: { where: studentsOf(filters.departments ?? null), select: { id: true, status: true } },
      },
      orderBy: { code: 'asc' },
    });
    const [published, equivalencies] = await Promise.all([
      publishedResults(this.prisma, batches.flatMap((b) => b.students.map((s) => s.id))),
      this.prisma.courseEquivalency.findMany(),
    ]);
    const results = byId(published);
    return {
      title: 'Batch performance',
      subtitle: await this.subtitle(filters),
      columns: ['Batch', 'Program', 'Students', 'Active', 'Capacity', 'With results', 'Average CGPA', 'Pass %', 'With failed courses'],
      rows: batches.map((b) => {
        const own = b.students.map((s) => results.get(s.id) ?? []).filter((r) => r.length);
        const all = own.flat();
        const cgpas = own.map((r) => gpa(bestAttempts(r))).filter((n): n is number => n !== null);
        return [
          b.code,
          b.program.code,
          b.students.length,
          b.students.filter((s) => s.status === 'ACTIVE').length,
          b.capacity ?? '',
          own.length,
          cgpas.length ? round2(cgpas.reduce((n, g) => n + g, 0) / cgpas.length) : '',
          all.length ? round2((all.filter((r) => r.passed).length / all.length) * 100) : '',
          own.filter((r) => outstandingResults(r, equivalencies).length).length,
        ];
      }),
    };
  }

  private students(filters: ReportFilters): Prisma.StudentProfileWhereInput {
    return {
      AND: [{ programId: filters.programId, batchId: filters.batchId }, studentsOf(filters.departments ?? null)],
    };
  }

  private async semester(filters: ReportFilters) {
    if (!filters.semesterId) throw new BadRequestException('Choose a semester for this report');
    const semester = await this.prisma.semester.findUnique({ where: { id: filters.semesterId } });
    if (!semester) throw new NotFoundException('Semester not found');
    return semester;
  }

  /** Says which students the report covers, so a printed copy can be read on its own. */
  private async subtitle(filters: ReportFilters, semesterName?: string) {
    const [program, batch] = await Promise.all([
      filters.programId ? this.prisma.program.findUnique({ where: { id: filters.programId } }) : null,
      filters.batchId ? this.prisma.batch.findUnique({ where: { id: filters.batchId } }) : null,
    ]);
    return [semesterName, program?.name ?? (filters.departments ? 'Your programs' : 'All programs'), batch && `Batch ${batch.code}`].filter(Boolean).join(' · ');
  }
}
