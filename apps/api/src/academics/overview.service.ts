import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface Detail {
  title: string;
  subtitle: string;
  stats: { label: string; value: number | string }[];
  facts: { label: string; value: string | null }[];
  tables: { title: string; columns: string[]; rows: { href?: string; cells: (string | number)[] }[] }[];
}

const fullName = (u?: { firstName: string; lastName: string } | null) =>
  u ? `${u.firstName} ${u.lastName}` : null;
const status = (active: boolean) => (active ? 'Active' : 'Inactive');

/** Read models: dashboard figures and the faculty / department / program detail pages. */
@Injectable()
export class OverviewService {
  constructor(private readonly prisma: PrismaService) {}

  async dashboard() {
    const db = this.prisma;
    const today = new Date(new Date().toISOString().slice(0, 10));
    const [faculties, departments, programs, courses, academicYears, batches] = await Promise.all([
      db.faculty.count(),
      db.department.count(),
      db.program.count(),
      db.course.count({ where: { active: true } }),
      db.academicYear.count(),
      db.batch.count({ where: { status: 'ACTIVE' } }),
    ]);
    const [currentYear, currentSemester, programRows, batchRows, semesters, grades, events, activity] =
      await Promise.all([
        db.academicYear.findFirst({ where: { isCurrent: true }, select: { name: true } }),
        db.semester.findFirst({ where: { status: 'ACTIVE' }, select: { name: true } }),
        db.program.findMany({
          select: {
            name: true,
            department: { select: { faculty: { select: { name: true } } } },
            _count: { select: { studentProfiles: { where: { status: 'ACTIVE' } } } },
          },
          orderBy: { name: 'asc' },
        }),
        db.batch.findMany({
          select: { name: true, _count: { select: { students: true } } },
          orderBy: [{ admissionYear: { startDate: 'asc' } }, { name: 'asc' }],
        }),
        db.semester.findMany({
          select: { name: true, semesterEnrollments: { select: { status: true } } },
          orderBy: { startDate: 'desc' },
          take: 6,
        }),
        db.assessmentGrade.groupBy({ by: ['grade'], where: { status: 'PUBLISHED' }, _count: true }),
        db.academicCalendarEvent.findMany({
          where: { endDate: { gte: today } },
          orderBy: { startDate: 'asc' },
          take: 6,
        }),
        db.auditLog.findMany({
          where: { action: { startsWith: 'academic.' } },
          orderBy: { createdAt: 'desc' },
          take: 8,
          include: { user: { select: { firstName: true, lastName: true } } },
        }),
      ]);

    const byFaculty = new Map<string, number>();
    for (const p of programRows) {
      const name = p.department.faculty.name;
      byFaculty.set(name, (byFaculty.get(name) ?? 0) + p._count.studentProfiles);
    }
    const count = (rows: { status: string }[], value: string) => rows.filter((r) => r.status === value).length;

    return {
      totals: { faculties, departments, programs, courses, academicYears, batches },
      currentYear: currentYear?.name ?? null,
      currentSemester: currentSemester?.name ?? null,
      studentsByFaculty: [...byFaculty].map(([label, value]) => ({ label, value })),
      studentsByProgram: programRows.map((p) => ({ label: p.name, value: p._count.studentProfiles })),
      studentsByBatch: batchRows.map((b) => ({ label: b.name, value: b._count.students })),
      progression: semesters
        .filter((s) => s.semesterEnrollments.length)
        .reverse()
        .map((s) => ({
          label: s.name,
          enrolled: count(s.semesterEnrollments, 'ENROLLED'),
          completed: count(s.semesterEnrollments, 'COMPLETED'),
          withdrawn: count(s.semesterEnrollments, 'WITHDRAWN'),
        })),
      performance: grades
        .map((g) => ({ label: g.grade ?? 'Ungraded', value: g._count }))
        .sort((a, b) => a.label.localeCompare(b.label)),
      events: events.map((e) => ({
        id: e.id,
        title: e.title,
        type: e.type,
        startDate: e.startDate,
        endDate: e.endDate,
      })),
      activity: activity.map((a) => ({
        id: a.id,
        action: a.action,
        entity: a.entityType,
        by: fullName(a.user),
        at: a.createdAt,
      })),
    };
  }

  /** People who can be a dean or head of department: active non-student accounts. */
  async staff() {
    const users = await this.prisma.user.findMany({
      where: { status: 'ACTIVE', studentProfile: { is: null }, roles: { none: { key: 'STUDENT' } } },
      select: { id: true, firstName: true, lastName: true },
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
    });
    return users.map((u) => ({ id: u.id, label: `${u.firstName} ${u.lastName}` }));
  }

  async faculty(id: string): Promise<Detail> {
    const faculty = await this.prisma.faculty.findUnique({
      where: { id },
      include: {
        dean: { select: { firstName: true, lastName: true } },
        departments: {
          orderBy: { name: 'asc' },
          include: {
            head: { select: { firstName: true, lastName: true } },
            _count: { select: { programs: true, courses: true } },
          },
        },
      },
    });
    if (!faculty) throw new NotFoundException('Faculty not found');
    const [students, programs, courses] = await Promise.all([
      this.prisma.studentProfile.count({
        where: { status: 'ACTIVE', academicProgram: { department: { facultyId: id } } },
      }),
      this.prisma.program.count({ where: { department: { facultyId: id } } }),
      this.prisma.course.count({ where: { OR: [{ facultyId: id }, { departmentInfo: { facultyId: id } }] } }),
    ]);
    return {
      title: faculty.name,
      subtitle: `${faculty.code} · ${status(faculty.active)}`,
      stats: [
        { label: 'Departments', value: faculty.departments.length },
        { label: 'Programs', value: programs },
        { label: 'Courses', value: courses },
        { label: 'Active students', value: students },
      ],
      facts: [
        { label: 'Dean', value: fullName(faculty.dean) },
        { label: 'Email', value: faculty.email },
        { label: 'Phone', value: faculty.phone },
        { label: 'Description', value: faculty.description },
      ],
      tables: [
        {
          title: 'Departments',
          columns: ['Code', 'Name', 'Head', 'Programs', 'Courses'],
          rows: faculty.departments.map((d) => ({
            href: `/academics/departments/${d.id}`,
            cells: [d.code, d.name, fullName(d.head) ?? '—', d._count.programs, d._count.courses],
          })),
        },
      ],
    };
  }

  async department(id: string): Promise<Detail> {
    const department = await this.prisma.department.findUnique({
      where: { id },
      include: {
        faculty: true,
        head: { select: { firstName: true, lastName: true } },
        programs: { orderBy: { name: 'asc' }, include: { _count: { select: { studentProfiles: true } } } },
        courses: { orderBy: { code: 'asc' } },
      },
    });
    if (!department) throw new NotFoundException('Department not found');
    return {
      title: department.name,
      subtitle: `${department.code} · ${status(department.active)}`,
      stats: [
        { label: 'Programs', value: department.programs.length },
        { label: 'Courses', value: department.courses.length },
        { label: 'Students', value: department.programs.reduce((n, p) => n + p._count.studentProfiles, 0) },
      ],
      facts: [
        { label: 'Faculty', value: department.faculty.name },
        { label: 'Head of department', value: fullName(department.head) },
        { label: 'Description', value: department.description },
      ],
      tables: [
        {
          title: 'Programs',
          columns: ['Code', 'Name', 'Degree type', 'Students'],
          rows: department.programs.map((p) => ({
            href: `/academics/programs/${p.id}`,
            cells: [p.code, p.name, p.level, p._count.studentProfiles],
          })),
        },
        {
          title: 'Courses',
          columns: ['Code', 'Title', 'Credits', 'Status'],
          rows: department.courses.map((c) => ({ cells: [c.code, c.title, c.credits, status(c.active)] })),
        },
      ],
    };
  }

  async program(id: string): Promise<Detail & { levelIds: string[] }> {
    const program = await this.prisma.program.findUnique({
      where: { id },
      include: {
        department: { include: { faculty: true } },
        batches: {
          orderBy: { name: 'asc' },
          include: { admissionYear: true, _count: { select: { students: true } } },
        },
        curricula: { orderBy: { createdAt: 'desc' }, include: { _count: { select: { courses: true, batches: true } } } },
        academicLevels: { select: { levelId: true } },
        _count: { select: { studentProfiles: true } },
      },
    });
    if (!program) throw new NotFoundException('Program not found');
    return {
      title: program.name,
      subtitle: `${program.code} · ${status(program.active)}`,
      stats: [
        { label: 'Students', value: program._count.studentProfiles },
        { label: 'Batches', value: program.batches.length },
        { label: 'Curricula', value: program.curricula.length },
        { label: 'Credits required', value: program.creditRequirement },
      ],
      facts: [
        { label: 'Faculty', value: program.department.faculty.name },
        { label: 'Department', value: program.department.name },
        { label: 'Degree type', value: program.level },
        { label: 'Duration', value: `${program.durationYears} years, ${program.totalSemesters} semesters` },
        { label: 'Admission requirements', value: program.admissionRequirements },
        { label: 'Description', value: program.description },
      ],
      tables: [
        {
          title: 'Batches',
          columns: ['Code', 'Name', 'Admission year', 'Students'],
          rows: program.batches.map((b) => ({
            href: `/academics/batches/${b.id}`,
            cells: [b.code, b.name, b.admissionYear?.name ?? '—', b._count.students],
          })),
        },
        {
          title: 'Curricula',
          columns: ['Status', 'Version', 'Courses', 'Batches'],
          rows: program.curricula.map((c) => ({
            href: `/academics/curricula/${c.id}`,
            cells: [c.status.charAt(0) + c.status.slice(1).toLowerCase(), c.name, c._count.courses, c._count.batches],
          })),
        },
      ],
      levelIds: program.academicLevels.map((l) => l.levelId),
    };
  }
}
