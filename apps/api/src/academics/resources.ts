import { BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { FINISHED } from './class.util';

export type FieldKind = 'string' | 'int' | 'bool' | 'date' | 'id' | { oneOf: readonly string[] };

export interface FieldSpec {
  type: FieldKind;
  required?: boolean;
  min?: number;
  max?: number;
  /** A blank value clears the column even for numbers. */
  nullable?: boolean;
}

export type Row = Record<string, any>;

export interface ResourceDef {
  model: string;
  label: string;
  fields: Record<string, FieldSpec>;
  include?: Row;
  /** Text columns matched by ?search=. Dots reach into relations. */
  search: string[];
  /** Columns accepted by ?sort=. The first is the default. */
  sort: string[];
  sortDesc?: boolean;
  /** Columns accepted as exact-match query filters. */
  filters?: string[];
  /** Cross-field rules, run on the merged record before it is written. */
  validate?: (data: Row, prisma: PrismaService, id?: string) => Promise<void>;
  /** Runs after a successful create or update. */
  after?: (record: Row, prisma: PrismaService) => Promise<unknown>;
  /** Returns why the record must be kept, if anything depends on it. */
  inUse?: (id: string, prisma: PrismaService) => Promise<string | null>;
}

const str: FieldSpec = { type: 'string' };
const reqStr: FieldSpec = { type: 'string', required: true };
const bool: FieldSpec = { type: 'bool' };
const date: FieldSpec = { type: 'date' };
const reqDate: FieldSpec = { type: 'date', required: true };
const ref: FieldSpec = { type: 'id' };
const reqRef: FieldSpec = { type: 'id', required: true };
const person = { select: { id: true, firstName: true, lastName: true } };

const PROGRAM_LEVELS = ['CERTIFICATE', 'DIPLOMA', 'BACHELORS', 'MASTERS', 'DOCTORATE'] as const;
const COURSE_TYPES = ['THEORY', 'PRACTICAL', 'THEORY_PRACTICAL'] as const;
const EVENT_TYPES = ['REGISTRATION', 'LECTURES', 'EXAMINATION', 'HOLIDAY', 'RESULTS', 'GRADUATION', 'OTHER'] as const;

const day = (d: Date) => d.toISOString().slice(0, 10);

function ordered(from: Date | null | undefined, to: Date | null | undefined, message: string) {
  if (from && to && from > to) throw new BadRequestException(message);
}

async function validateAcademicYear(data: Row, prisma: PrismaService, id?: string) {
  ordered(data.startDate, data.endDate, 'The end date must be after the start date');
  const clash = await prisma.academicYear.findFirst({
    where: { id: { not: id }, startDate: { lte: data.endDate }, endDate: { gte: data.startDate } },
  });
  if (clash) throw new BadRequestException(`Dates overlap academic year ${clash.name}`);

  if (!id) return;
  const outside = { OR: [{ startDate: { lt: data.startDate } }, { endDate: { gt: data.endDate } }] };
  const semester = await prisma.semester.findFirst({ where: { academicYearId: id, ...outside } });
  if (semester) throw new BadRequestException(`${semester.name} would fall outside the academic year`);
  const event = await prisma.academicCalendarEvent.findFirst({ where: { academicYearId: id, ...outside } });
  if (event) throw new BadRequestException(`The event "${event.title}" would fall outside the academic year`);
}

async function validateSemester(data: Row, prisma: PrismaService, id?: string) {
  ordered(data.startDate, data.endDate, 'The end date must be after the start date');
  ordered(data.registrationOpens, data.registrationDeadline, 'Registration must open before it closes');
  ordered(data.registrationDeadline, data.endDate, 'Registration must close before the semester ends');
  ordered(data.startDate, data.examStart, 'Examinations cannot start before the semester');
  ordered(data.examStart, data.examEnd, 'The examination period ends before it starts');
  ordered(data.examEnd, data.resultsPublishAt, 'Results cannot be published before examinations end');

  const year = await prisma.academicYear.findUnique({ where: { id: data.academicYearId } });
  if (!year) throw new BadRequestException('Academic year not found');
  if (year.status === 'CLOSED') throw new BadRequestException(`Academic year ${year.name} is closed`);
  if (data.startDate < year.startDate || data.endDate > year.endDate) {
    throw new BadRequestException(
      `Semester must fall within ${year.name} (${day(year.startDate)} to ${day(year.endDate)})`,
    );
  }
  const clash = await prisma.semester.findFirst({
    where: {
      id: { not: id },
      academicYearId: year.id,
      startDate: { lte: data.endDate },
      endDate: { gte: data.startDate },
    },
  });
  if (clash) throw new BadRequestException(`Dates overlap ${clash.name}`);
}

async function validateEvent(data: Row, prisma: PrismaService) {
  ordered(data.startDate, data.endDate, 'The end date must be on or after the start date');
  const year = await prisma.academicYear.findUnique({ where: { id: data.academicYearId } });
  if (!year) throw new BadRequestException('Academic year not found');
  if (data.startDate < year.startDate || data.endDate > year.endDate) {
    throw new BadRequestException(`Event must fall within academic year ${year.name}`);
  }
  if (data.semesterId) {
    const semester = await prisma.semester.findUnique({ where: { id: data.semesterId } });
    if (!semester || semester.academicYearId !== year.id) {
      throw new BadRequestException('That semester belongs to a different academic year');
    }
  }
}

async function validateBatch(data: Row, prisma: PrismaService, id?: string) {
  const [program, year] = await Promise.all([
    prisma.program.findUnique({ where: { id: data.programId } }),
    prisma.academicYear.findUnique({ where: { id: data.admissionYearId ?? '' } }),
  ]);
  if (!program) throw new BadRequestException('Program not found');
  if (!year) throw new BadRequestException('Admission academic year is required');

  if (data.startingSemesterId) {
    const semester = await prisma.semester.findUnique({ where: { id: data.startingSemesterId } });
    if (!semester || semester.academicYearId !== year.id) {
      throw new BadRequestException('The starting semester must belong to the admission year');
    }
  }
  const admitted = year.startDate.getUTCFullYear();
  if (data.expectedGraduationYear && data.expectedGraduationYear < admitted) {
    throw new BadRequestException(`Expected graduation cannot be before ${admitted}`);
  }

  if (!id) {
    if (!program.active) throw new BadRequestException('Batches cannot be added to an inactive program');
    data.expectedGraduationYear ??= admitted + program.durationYears;
    return;
  }
  const current = await prisma.batch.findUnique({
    where: { id },
    include: { _count: { select: { students: true } } },
  });
  const students = current?._count.students ?? 0;
  if (students && current!.programId !== data.programId) {
    throw new BadRequestException('The program cannot change while the batch has students');
  }
  if (data.capacity && data.capacity < students) {
    throw new BadRequestException(`The batch already has ${students} students`);
  }
}

async function validateBatchCurriculum(data: Row, prisma: PrismaService, id?: string) {
  const current = id ? await prisma.batch.findUnique({ where: { id } }) : null;
  if (data.curriculumId) {
    const curriculum = await prisma.programCurriculum.findUnique({ where: { id: data.curriculumId } });
    if (!curriculum || curriculum.programId !== data.programId) {
      throw new BadRequestException('The curriculum belongs to a different program');
    }
    if (curriculum.status !== 'PUBLISHED' && current?.curriculumId !== curriculum.id) {
      throw new BadRequestException('Only a published curriculum can be given to a batch');
    }
  }
  if (id && current?.curriculumId && current.curriculumId !== data.curriculumId) {
    const following = await prisma.studentProfile.count({
      where: { batchId: id, curriculumId: current.curriculumId },
    });
    if (following) {
      throw new BadRequestException(`${following} students already follow the batch's current curriculum`);
    }
  }
}

async function validateCurriculum(data: Row, prisma: PrismaService, id?: string) {
  const program = await prisma.program.findUnique({ where: { id: data.programId } });
  if (!program) throw new BadRequestException('Program not found');
  if (!id) return;
  const current = await prisma.programCurriculum.findUnique({ where: { id } });
  if (current?.status !== 'DRAFT') {
    throw new BadRequestException('Only a draft curriculum can be edited. Create a new version instead');
  }
  if (current.programId !== data.programId) {
    throw new BadRequestException('A curriculum cannot move to another program');
  }
}

/** Student numbers are built from the faculty code, so codes and names must tell faculties apart. */
async function validateFaculty(data: Row, prisma: PrismaService, id?: string) {
  const same = (a: unknown, b: unknown) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
  const others = await prisma.faculty.findMany({
    where: id ? { id: { not: id } } : {},
    select: { code: true, name: true },
  });
  const code = others.find((f) => same(f.code, data.code));
  if (code) throw new BadRequestException(`The faculty code ${code.code} is already used by ${code.name}`);
  const name = others.find((f) => same(f.name, data.name));
  if (name) throw new BadRequestException(`A faculty named ${name.name} already exists`);
}

async function validateSection(data: Row, prisma: PrismaService, id?: string) {
  const batch = await prisma.batch.findUnique({ where: { id: data.batchId } });
  if (!batch) throw new BadRequestException('Batch not found');
  if (batch.status === 'CLOSED') throw new BadRequestException('Classes of a closed batch cannot be changed');

  const current = id
    ? await prisma.batchSection.findUnique({
        where: { id },
        include: {
          semester: true,
          _count: { select: { members: true, courseAssignments: true, timetableSlots: true } },
        },
      })
    : null;
  if (current && current.batchId !== data.batchId) {
    throw new BadRequestException('A class cannot move to another batch');
  }
  if (current?.semester && FINISHED.includes(current.semester.status)) {
    throw new BadRequestException(`${current.semester.name} has finished, so its classes cannot change`);
  }

  if (!data.semesterId) throw new BadRequestException('Choose the academic semester of the class');
  const semester = await prisma.semester.findUnique({ where: { id: data.semesterId } });
  if (!semester) throw new BadRequestException('Semester not found');
  if (FINISHED.includes(semester.status)) {
    throw new BadRequestException(`${semester.name} has finished. Choose a current or coming semester`);
  }
  if (current?.semesterId && current.semesterId !== semester.id) {
    const { members, courseAssignments, timetableSlots } = current._count;
    if (members || courseAssignments || timetableSlots) {
      throw new BadRequestException(
        'The semester cannot change once the class has students, courses or timetable entries. Create a new class',
      );
    }
  }

  const sameSemester = { id: { not: id }, semesterId: semester.id };
  const insensitive = (equals: string) => ({ equals, mode: 'insensitive' as const });
  if (await prisma.batchSection.count({ where: { ...sameSemester, batchId: batch.id, name: insensitive(data.name) } })) {
    throw new BadRequestException(`${batch.name} already has a class named ${data.name} in ${semester.name}`);
  }
  if (data.code && (await prisma.batchSection.count({ where: { ...sameSemester, code: insensitive(data.code) } }))) {
    throw new BadRequestException(`The class code ${data.code} is already used in ${semester.name}`);
  }
  if (data.shiftId && data.shiftId !== current?.shiftId) {
    const shift = await prisma.shift.findUnique({ where: { id: data.shiftId } });
    if (!shift?.active) throw new BadRequestException('Shift not found or inactive');
  }
  if (data.coordinatorId && data.coordinatorId !== current?.coordinatorId) {
    await requireLecturer(prisma, data.coordinatorId);
  }
  const students = current?._count.members ?? 0;
  if (data.capacity && data.capacity < students) {
    throw new BadRequestException(`The class already has ${students} students`);
  }
}

async function requireLecturer(prisma: PrismaService, userId: string) {
  const user = await prisma.user.findFirst({ where: { id: userId, roles: { some: { key: 'LECTURER' } } } });
  if (!user) throw new BadRequestException('Choose a user with the lecturer role');
}

async function validateCourseAssignment(data: Row, prisma: PrismaService, id?: string) {
  const [course, semester, section] = await Promise.all([
    prisma.course.findUnique({ where: { id: data.courseId } }),
    prisma.semester.findUnique({ where: { id: data.semesterId } }),
    data.sectionId
      ? prisma.batchSection.findUnique({ where: { id: data.sectionId }, include: { batch: true } })
      : null,
  ]);
  if (!course) throw new BadRequestException('Course not found');
  if (!semester) throw new BadRequestException('Semester not found');
  await requireLecturer(prisma, data.lecturerId);

  if (!data.sectionId) {
    const duplicate = await prisma.courseAssignment.count({
      where: {
        id: { not: id },
        sectionId: null,
        courseId: course.id,
        semesterId: semester.id,
        lecturerId: data.lecturerId,
      },
    });
    if (duplicate) throw new BadRequestException('This lecturer is already assigned to the course');
    return;
  }
  if (!section) throw new BadRequestException('Class not found');
  if (section.semesterId !== semester.id) {
    throw new BadRequestException('That class belongs to another semester');
  }
  if (FINISHED.includes(semester.status)) throw new BadRequestException(`${semester.name} has finished`);
  if (!section.active || section.batch.status === 'CLOSED') {
    throw new BadRequestException(`${section.name} is not taking courses: it is inactive or its batch is closed`);
  }
  const taken = await prisma.courseAssignment.findFirst({
    where: { id: { not: id }, sectionId: section.id, courseId: course.id, semesterId: semester.id },
    include: { lecturer: true },
  });
  if (taken) {
    throw new BadRequestException(
      `${section.name} already takes ${course.code} with ${taken.lecturer.firstName} ${taken.lecturer.lastName}`,
    );
  }
}

const blockedBy = (count: number, what: string) =>
  count ? `it has ${count} ${what}. Deactivate or reassign instead` : null;

export const RESOURCES: Record<string, ResourceDef> = {
  faculties: {
    model: 'faculty',
    label: 'Faculty',
    fields: { code: reqStr, name: reqStr, description: str, deanId: ref, email: str, phone: str, active: bool },
    include: { dean: person, _count: { select: { departments: true } } },
    search: ['name', 'code'],
    sort: ['name', 'code', 'createdAt'],
    filters: ['active'],
    inUse: async (id, prisma) =>
      blockedBy(await prisma.department.count({ where: { facultyId: id } }), 'departments'),
    validate: validateFaculty,
  },
  departments: {
    model: 'department',
    label: 'Department',
    fields: { code: reqStr, name: reqStr, facultyId: reqRef, headId: ref, description: str, active: bool },
    include: { faculty: true, head: person, _count: { select: { programs: true, courses: true } } },
    search: ['name', 'code'],
    sort: ['name', 'code', 'createdAt'],
    filters: ['facultyId', 'active'],
    inUse: async (id, prisma) =>
      blockedBy(await prisma.program.count({ where: { departmentId: id } }), 'programs') ??
      blockedBy(await prisma.course.count({ where: { departmentId: id } }), 'courses'),
  },
  programs: {
    model: 'program',
    label: 'Program',
    fields: {
      code: reqStr,
      name: reqStr,
      departmentId: reqRef,
      level: { type: { oneOf: PROGRAM_LEVELS } },
      durationYears: { type: 'int', min: 1, max: 12 },
      totalSemesters: { type: 'int', min: 1, max: 36 },
      creditRequirement: { type: 'int', min: 0, max: 1000 },
      admissionRequirements: str,
      description: str,
      active: bool,
    },
    include: { department: { include: { faculty: true } }, _count: { select: { studentProfiles: true } } },
    search: ['name', 'code'],
    sort: ['name', 'code', 'level', 'createdAt'],
    filters: ['departmentId', 'level', 'active'],
    inUse: async (id, prisma) =>
      blockedBy(await prisma.studentProfile.count({ where: { programId: id } }), 'students') ??
      blockedBy(await prisma.batch.count({ where: { programId: id } }), 'batches') ??
      blockedBy(await prisma.programCurriculum.count({ where: { programId: id } }), 'curricula'),
  },
  'academic-levels': {
    model: 'academicLevel',
    label: 'Academic level',
    fields: { number: { type: 'int', required: true, min: 1, max: 20 }, name: reqStr, description: str, active: bool },
    include: { _count: { select: { programs: true } } },
    search: ['name'],
    sort: ['number', 'name'],
    filters: ['active'],
    inUse: async (id, prisma) =>
      blockedBy(await prisma.programAcademicLevel.count({ where: { levelId: id } }), 'programs'),
  },
  'academic-years': {
    model: 'academicYear',
    label: 'Academic year',
    fields: { name: reqStr, startDate: reqDate, endDate: reqDate },
    include: { semesters: { orderBy: { number: 'asc' } }, _count: { select: { semesters: true } } },
    search: ['name'],
    sort: ['startDate', 'name'],
    sortDesc: true,
    filters: ['status'],
    validate: validateAcademicYear,
    inUse: async (id, prisma) =>
      blockedBy(await prisma.semester.count({ where: { academicYearId: id } }), 'semesters') ??
      blockedBy(await prisma.academicCalendarEvent.count({ where: { academicYearId: id } }), 'events'),
  },
  semesters: {
    model: 'semester',
    label: 'Semester',
    // Status is changed only through the activate / complete / close actions.
    fields: {
      name: reqStr,
      code: reqStr,
      academicYearId: reqRef,
      number: { type: 'int', required: true, min: 1, max: 12 },
      type: { type: { oneOf: ['REGULAR', 'SUMMER'] } },
      startDate: reqDate,
      endDate: reqDate,
      registrationOpens: date,
      registrationDeadline: date,
      examStart: date,
      examEnd: date,
      resultsPublishAt: date,
    },
    include: { academicYear: true },
    search: ['name', 'code'],
    sort: ['startDate', 'name', 'number'],
    sortDesc: true,
    filters: ['academicYearId', 'status'],
    validate: validateSemester,
    inUse: async (id, prisma) =>
      blockedBy(await prisma.semesterEnrollment.count({ where: { semesterId: id } }), 'student registrations') ??
      blockedBy(await prisma.studentEnrollment.count({ where: { semesterId: id } }), 'course registrations') ??
      blockedBy(await prisma.exam.count({ where: { semesterId: id } }), 'exams'),
  },
  'calendar-events': {
    model: 'academicCalendarEvent',
    label: 'Calendar event',
    fields: {
      title: reqStr,
      type: { type: { oneOf: EVENT_TYPES }, required: true },
      academicYearId: reqRef,
      semesterId: ref,
      startDate: reqDate,
      endDate: reqDate,
      description: str,
    },
    include: { academicYear: true, semester: true },
    search: ['title'],
    sort: ['startDate', 'title'],
    filters: ['academicYearId', 'semesterId', 'type'],
    validate: validateEvent,
  },
  shifts: {
    model: 'shift',
    label: 'Shift',
    fields: { code: reqStr, name: reqStr, startTime: str, endTime: str, active: bool },
    include: { _count: { select: { students: true } } },
    search: ['name', 'code'],
    sort: ['startTime', 'name', 'code'],
    filters: ['active'],
    inUse: async (id, prisma) =>
      blockedBy(await prisma.studentProfile.count({ where: { shiftId: id } }), 'students'),
  },
  batches: {
    model: 'batch',
    label: 'Batch',
    // Status is changed only through the activate / close actions.
    fields: {
      code: reqStr,
      name: reqStr,
      programId: reqRef,
      admissionYearId: reqRef,
      startingSemesterId: ref,
      curriculumId: ref,
      expectedGraduationYear: { type: 'int', min: 1900, max: 2200, nullable: true },
      capacity: { type: 'int', min: 1, max: 100000, nullable: true },
      description: str,
    },
    include: {
      program: true,
      admissionYear: true,
      startingSemester: true,
      curriculum: { select: { id: true, name: true } },
      _count: { select: { students: true, sections: true } },
    },
    search: ['name', 'code'],
    sort: ['name', 'code', 'createdAt'],
    filters: ['programId', 'admissionYearId', 'status'],
    validate: async (data, prisma, id) => {
      await validateBatch(data, prisma, id);
      await validateBatchCurriculum(data, prisma, id);
    },
    // Members who have no curriculum yet take the batch's.
    after: async (batch, prisma) => {
      if (!batch.curriculumId) return;
      await prisma.studentProfile.updateMany({
        where: { batchId: batch.id, curriculumId: null },
        data: { curriculumId: batch.curriculumId },
      });
    },
    inUse: async (id, prisma) =>
      blockedBy(await prisma.studentProfile.count({ where: { batchId: id } }), 'students') ??
      blockedBy(await prisma.batchSection.count({ where: { batchId: id } }), 'classes'),
  },
  // Classes: one teaching group of a batch in one semester.
  'batch-sections': {
    model: 'batchSection',
    label: 'Class',
    fields: {
      batchId: reqRef,
      semesterId: reqRef,
      name: reqStr,
      code: reqStr,
      shiftId: ref,
      coordinatorId: ref,
      capacity: { type: 'int', required: true, min: 1, max: 10000 },
      active: bool,
    },
    include: {
      semester: { select: { id: true, name: true, status: true } },
      _count: { select: { members: true } },
    },
    search: ['name', 'code'],
    sort: ['name', 'code'],
    filters: ['batchId', 'semesterId'],
    validate: validateSection,
    inUse: async (id, prisma) =>
      blockedBy(await prisma.classMembership.count({ where: { sectionId: id } }), 'students') ??
      blockedBy(await prisma.courseAssignment.count({ where: { sectionId: id } }), 'courses') ??
      blockedBy(await prisma.timetableSlot.count({ where: { sectionId: id } }), 'timetable entries') ??
      blockedBy(await prisma.assignment.count({ where: { sectionIds: { has: id } } }), 'assignments'),
  },
  categories: {
    model: 'courseCategory',
    label: 'Course category',
    fields: { code: reqStr, name: reqStr, description: str, active: bool },
    search: ['name', 'code'],
    sort: ['name', 'code'],
    filters: ['active'],
  },
  courses: {
    model: 'course',
    label: 'Course',
    fields: {
      code: reqStr,
      title: reqStr,
      credits: { type: 'int', min: 0, max: 60 },
      type: { type: { oneOf: COURSE_TYPES } },
      level: { type: 'int', min: 1, max: 20, nullable: true },
      description: str,
      courseCategoryId: ref,
      facultyId: ref,
      departmentId: ref,
      active: bool,
    },
    include: { faculty: true, departmentInfo: true, courseCategory: true },
    search: ['title', 'code'],
    sort: ['code', 'title', 'credits'],
    filters: ['departmentId', 'facultyId', 'courseCategoryId', 'type', 'active'],
    // Deleting a course would cascade into academic history, so any use blocks it.
    inUse: async (id, prisma) => {
      const where = { where: { courseId: id } };
      return (
        blockedBy(await prisma.curriculumCourse.count(where), 'curriculum entries') ??
        blockedBy(await prisma.coursePrerequisite.count({ where: { prerequisiteId: id } }), 'courses requiring it') ??
        blockedBy(await prisma.studentEnrollment.count(where), 'student registrations') ??
        blockedBy(await prisma.assessmentGrade.count(where), 'grades') ??
        blockedBy(await prisma.exam.count(where), 'exams') ??
        blockedBy(await prisma.assignment.count(where), 'assignments') ??
        blockedBy(await prisma.attendanceRecord.count(where), 'attendance records')
      );
    },
  },
  curricula: {
    model: 'programCurriculum',
    label: 'Curriculum',
    // Status is changed only through publish / archive.
    fields: { programId: reqRef, name: reqStr, effectiveYearId: ref, notes: str },
    include: {
      program: { select: { id: true, code: true, name: true } },
      effectiveYear: { select: { name: true } },
      _count: { select: { courses: true, batches: true } },
    },
    search: ['name', 'program.name'],
    sort: ['createdAt', 'name'],
    sortDesc: true,
    filters: ['programId', 'status'],
    validate: validateCurriculum,
    inUse: async (id, prisma) => {
      const current = await prisma.programCurriculum.findUnique({ where: { id } });
      if (current && current.status !== 'DRAFT') return 'only drafts can be deleted. Archive it instead';
      return blockedBy(await prisma.batch.count({ where: { curriculumId: id } }), 'batches');
    },
  },
  'course-assignments': {
    model: 'courseAssignment',
    label: 'Course assignment',
    fields: { courseId: reqRef, lecturerId: reqRef, semesterId: reqRef, sectionId: ref },
    include: {
      course: { select: { id: true, code: true, title: true } },
      semester: { select: { id: true, name: true, code: true } },
      lecturer: { select: { id: true, firstName: true, lastName: true, email: true } },
      section: { select: { id: true, name: true, code: true, batch: { select: { code: true } } } },
    },
    search: ['course.title', 'course.code'],
    sort: ['createdAt'],
    sortDesc: true,
    filters: ['courseId', 'lecturerId', 'semesterId', 'sectionId'],
    validate: validateCourseAssignment,
    inUse: async (id, prisma) => {
      const row = await prisma.courseAssignment.findUnique({ where: { id }, include: { semester: true } });
      return row?.sectionId && FINISHED.includes(row.semester.status)
        ? 'it is the record of a finished semester'
        : null;
    },
  },
};
