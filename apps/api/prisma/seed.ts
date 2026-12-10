import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import {
  DocumentCategory,
  StudentGender,
  StudentStatus,
  SuspensionStatus,
  AttendanceStatus,
  SubmissionStatus,
  InvoiceStatus,
  PaymentMethod,
  NotificationType,
  ProgramLevel,
  RegistrationStatus,
  RoomType,
  ExamType,
  ExamStatus,
  GradeStatus,
  FeeType,
  FeeApplyTo,
  DiscountType,
  ScholarshipType,
  ScholarshipStatus,
  ExpenseCategory,
  ExpenseStatus,
  PayrollStatus,
  EmploymentType,
  ContractStatus,
  LeaveType,
  LeaveStatus,
  PerformanceRating,
  PerformanceStatus,
  JobType,
  JobStatus,
  ApplicationStatus,
} from '@prisma/client';
import {
  Permission,
  RoleKey,
  ROLE_PERMISSIONS,
} from '@university-erp/shared';

const prisma = new PrismaClient();

const SEED_PASSWORD = process.env.SEED_PASSWORD || 'ChangeMe123!';

function nameTokens(fullName: string): string[] {
  return fullName
    .replace(/^(dr\.|mrs\.|mr\.|ms\.|prof\.)\s*/i, '')
    .split(/\s+/)
    .filter((t) => t.length > 1)
    .map((t) => t.toLowerCase());
}

const PERMISSION_CATEGORIES: Record<string, string> = {
  system: 'System',
  academic: 'Academic',
  student: 'Student Records',
  finance: 'Finance',
  hr: 'Human Resources',
  timetable: 'Timetable',
  attendance: 'Attendance',
  exams: 'Examinations',
  assignments: 'Assignments',
  results: 'Results',
  reports: 'Reports & Analytics',
  self: 'Self Service',
};

async function main() {
  console.log('Seeding University ERP database...');
  const passwordHash = await bcrypt.hash(SEED_PASSWORD, 12);

  // 1. Permissions
  const permissionValues = Object.values(Permission);
  await prisma.permission.createMany({
    data: permissionValues.map((key) => ({
      key: key as string,
      name: key.split('.').pop() ?? key,
      category: PERMISSION_CATEGORIES[key.split('.')[0]] ?? 'Other',
    })),
    skipDuplicates: true,
  });
  console.log(`  permissions: ${permissionValues.length}`);

  // 2. Roles + pivot permissions
  const allPermissions = await prisma.permission.findMany();
  const permissionByKey = new Map(allPermissions.map((p) => [p.key, p]));

  for (const roleKey of Object.keys(ROLE_PERMISSIONS) as RoleKey[]) {
    const keys = ROLE_PERMISSIONS[roleKey] as readonly string[];
    const connect = keys
      .map((k) => permissionByKey.get(k))
      .filter((p): p is NonNullable<typeof p> => Boolean(p))
      .map((p) => ({ id: p.id }));

    await prisma.role.upsert({
      where: { key: roleKey },
      update: { permissions: { set: connect } },
      create: {
        key: roleKey,
        name: prettifyRole(roleKey),
        system: true,
        permissions: { connect },
      },
    });
  }
  console.log(`  roles: ${Object.keys(ROLE_PERMISSIONS).length}`);

  // 3. Campus
  const campus = await prisma.campus.upsert({
    where: { id: 'campus-main' },
    update: {},
    create: {
      id: 'campus-main',
      name: 'Main Campus',
      shortName: 'MAIN',
      address: '1 University Way, Education City',
      active: true,
    },
  });

  // 4. Users (verified, ACTIVE)
  await upsertUser('admin@university.edu', 'Ada', 'Lovelace', [RoleKey.SUPER_ADMIN], campus.id, passwordHash);
  await upsertUser('institution@university.edu', 'Carl', 'Gauss', [RoleKey.INSTITUTION_ADMIN], campus.id, passwordHash);
  await upsertUser('registrar@university.edu', 'Grace', 'Hopper', [RoleKey.REGISTRAR], campus.id, passwordHash);
  await upsertUser('finance@university.edu', 'Alan', 'Turing', [RoleKey.FINANCE_OFFICER], campus.id, passwordHash);
  await upsertUser('hr@university.edu', 'Katherine', 'Johnson', [RoleKey.HR_OFFICER], campus.id, passwordHash);
  await upsertUser('lecturer@university.edu', 'Edwin', 'Hubble', [RoleKey.LECTURER], campus.id, passwordHash);
  await upsertUser('dean@university.edu', 'Barbara', 'McClintock', [RoleKey.FACULTY_DEAN], campus.id, passwordHash);
  await upsertUser('student@university.edu', 'Marie', 'Curie', [RoleKey.STUDENT], campus.id, passwordHash);

  const alice = await upsertUser('alice@student.university.edu', 'Alice', 'Nakamoto', [RoleKey.STUDENT], campus.id, passwordHash);
  const bob = await upsertUser('bob@student.university.edu', 'Bob', 'Turing', [RoleKey.STUDENT], campus.id, passwordHash);
  const marie = await prisma.user.findUniqueOrThrow({ where: { email: 'student@university.edu' } });

  await seedStudentData(marie, alice, bob);
  await seedAcademicData(marie, alice, bob);
  await seedAcademicManagement(marie, alice, bob);
  await seedAdmissions();
  await seedTimetable();
  await seedExaminations();
  await seedLecturerMessages();
  await seedFinance(marie, alice, bob);
  await seedHr(marie, alice, bob);

  console.log(`Seed complete.
  Super Admin:  admin@university.edu / ${SEED_PASSWORD}
  Institution:  institution@university.edu / ${SEED_PASSWORD}
  Registrar:    registrar@university.edu / ${SEED_PASSWORD}
  Finance:      finance@university.edu / ${SEED_PASSWORD}
  HR:           hr@university.edu / ${SEED_PASSWORD}
  Lecturer:     lecturer@university.edu / ${SEED_PASSWORD}
  Faculty Dean: dean@university.edu / ${SEED_PASSWORD}
  Student:      student@university.edu / ${SEED_PASSWORD}`);
}

function prettifyRole(key: string): string {
  return key
    .toLowerCase()
    .split('_')
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join(' ');
}

function seedGradeFromScore(score: number): { grade: string; points: number } {
  const scale: { min: number; letter: string; points: number }[] = [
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
  const hit = scale.find((g) => score >= g.min) ?? scale[scale.length - 1];
  return { grade: hit.letter, points: hit.points };
}

interface UserWithId {
  id: string;
}

async function seedTimetable() {
  const roomDefs: { code: string; name: string; building: string; floor: string; capacity: number; type: RoomType; equipment: string[] }[] = [
    { code: 'LH-101', name: 'Main Lecture Hall', building: 'Block A', floor: '1', capacity: 120, type: 'LECTURE_HALL', equipment: ['PROJECTOR', 'MICROPHONE'] },
    { code: 'LH-102', name: 'Lecture Hall 2', building: 'Block A', floor: '1', capacity: 80, type: 'LECTURE_HALL', equipment: ['PROJECTOR'] },
    { code: 'CL-201', name: 'Computer Lab 1', building: 'Block B', floor: '2', capacity: 40, type: 'LABORATORY', equipment: ['COMPUTERS', 'PROJECTOR'] },
    { code: 'CL-202', name: 'Computer Lab 2', building: 'Block B', floor: '2', capacity: 30, type: 'LABORATORY', equipment: ['COMPUTERS'] },
    { code: 'SR-301', name: 'Seminar Room', building: 'Block C', floor: '3', capacity: 25, type: 'SEMINAR', equipment: ['WHITEBOARD'] },
  ];
  const rooms: { code: string; id: string }[] = [];
  for (const r of roomDefs) {
    const room = await prisma.room.upsert({
      where: { code: r.code },
      update: { capacity: r.capacity, type: r.type, equipment: r.equipment },
      create: { ...r },
    });
    rooms.push({ code: r.code, id: room.id });
  }

  const courses = await prisma.course.findMany();
  const byCode = new Map(courses.map((c) => [c.code, c]));
  const semester = await prisma.semester.findFirst({ where: { isActive: true } });

  const sampleSlots: { course: string; room: string; day: number; start: string; end: string }[] = [
    { course: 'CS101', room: 'LH-101', day: 1, start: '08:00', end: '09:30' },
    { course: 'CS102', room: 'LH-102', day: 1, start: '10:00', end: '11:30' },
    { course: 'MATH101', room: 'LH-102', day: 2, start: '08:00', end: '09:30' },
    { course: 'CS210', room: 'CL-201', day: 3, start: '13:00', end: '14:30' },
    { course: 'CS340', room: 'CL-202', day: 4, start: '10:00', end: '11:30' },
    { course: 'PHYS101', room: 'LH-101', day: 5, start: '14:00', end: '15:30' },
  ];

  // Assign each demo course to the lecturer it names, for the active semester.
  if (semester) {
    const lecturers = await prisma.user.findMany({ where: { roles: { some: { key: 'LECTURER' } } } });
    for (const course of courses) {
      const match = lecturers.find((l) =>
        nameTokens(`${l.firstName} ${l.lastName}`).some((t) => course.lecturer?.toLowerCase().includes(t)),
      );
      if (!match) continue;
      const key = { courseId: course.id, lecturerId: match.id, semesterId: semester.id };
      await prisma.courseAssignment.upsert({
        where: { courseId_lecturerId_semesterId: key },
        update: {},
        create: key,
      });
    }
  }

  // Demo shifts
  for (const s of [
    { code: 'AM', name: 'Morning', startTime: '07:30', endTime: '12:30' },
    { code: 'PM', name: 'Afternoon', startTime: '13:00', endTime: '17:30' },
    { code: 'EVE', name: 'Evening', startTime: '18:00', endTime: '21:00' },
  ]) {
    await prisma.shift.upsert({ where: { code: s.code }, update: {}, create: s });
  }

  const lecturer = await prisma.user.findFirst({ where: { roles: { some: { key: 'LECTURER' } } } });
  if (lecturer) {
    const tokens = nameTokens(`${lecturer.firstName} ${lecturer.lastName}`);
    const lecturerCourseIds = (
      await prisma.course.findMany({ where: { active: true, lecturer: { not: null } }, select: { id: true, lecturer: true } })
    )
      .filter((c) => tokens.some((t) => c.lecturer?.toLowerCase().includes(t)))
      .map((c) => c.id);

    for (const s of sampleSlots) {
      const course = byCode.get(s.course);
      const room = rooms.find((r) => r.code === s.room);
      if (!course || !room) continue;
      const exists = await prisma.timetableSlot.findFirst({
        where: { courseId: course.id, dayOfWeek: s.day, startTime: s.start },
      });
      if (exists) {
        if (lecturerCourseIds.includes(course.id)) {
          await prisma.timetableSlot.update({ where: { id: exists.id }, data: { lecturerId: lecturer.id } });
        }
        continue;
      }
      await prisma.timetableSlot.create({
        data: {
          semesterId: semester?.id ?? undefined,
          courseId: course.id,
          roomId: room.id,
          lecturerId: lecturerCourseIds.includes(course.id) ? lecturer.id : undefined,
          dayOfWeek: s.day,
          startTime: s.start,
          endTime: s.end,
        },
      });
    }

    const defs = [
      { dayOfWeek: 1, startTime: '08:00', endTime: '17:00' },
      { dayOfWeek: 2, startTime: '08:00', endTime: '17:00' },
      { dayOfWeek: 3, startTime: '08:00', endTime: '17:00' },
      { dayOfWeek: 4, startTime: '08:00', endTime: '17:00' },
      { dayOfWeek: 5, startTime: '08:00', endTime: '17:00' },
    ];
    for (const d of defs) {
      const exists = await prisma.lecturerAvailability.findFirst({
        where: { lecturerId: lecturer.id, dayOfWeek: d.dayOfWeek },
      });
      if (!exists) {
        await prisma.lecturerAvailability.create({ data: { lecturerId: lecturer.id, ...d, active: true } });
      }
    }
  }

  console.log('  timetable: rooms=5, slots=6, availability=5 days');
}

async function seedExaminations() {
  const courses = await prisma.course.findMany();
  const byCode = new Map(courses.map((c) => [c.code, c]));
  const students = await prisma.studentProfile.findMany({ include: { user: true } });
  const semester = await prisma.semester.findFirst({ where: { isActive: true } });
  const registrar = await prisma.user.findFirst({ where: { roles: { some: { key: 'REGISTRAR' } } } });
  const actorId = registrar?.id ?? undefined;

  // Standard exam types managed by admin — shared across every faculty and course.
  const templateDefs: { type: ExamType; label: string; description: string; maxMarks: number; weightPct: number }[] = [
    { type: ExamType.FINAL, label: 'Final Exam', description: 'End-of-semester examination', maxMarks: 100, weightPct: 50 },
    { type: ExamType.MIDTERM, label: 'Mid-term Exam', description: 'Mid-semester examination', maxMarks: 50, weightPct: 20 },
    { type: ExamType.PRACTICAL, label: 'Practical Exam', description: 'Practical / lab-based assessment', maxMarks: 50, weightPct: 15 },
    { type: ExamType.CAT, label: 'CAT', description: 'Continuous assessment test', maxMarks: 30, weightPct: 10 },
    { type: ExamType.ATTENDANCE, label: 'Attendance', description: 'Class attendance component', maxMarks: 5, weightPct: 5 },
  ];
  for (const t of templateDefs) {
    await prisma.examTemplate.upsert({
      where: { type: t.type },
      update: { label: t.label, description: t.description, maxMarks: t.maxMarks, weightPct: t.weightPct, active: true },
      create: { type: t.type, label: t.label, description: t.description, maxMarks: t.maxMarks, weightPct: t.weightPct, active: true },
    });
  }

  const examDefs: { id: string; title: string; type: ExamType; course: string; weightPct: number; maxMarks: number; date: string }[] = [
    { id: 'a1000000-0000-4000-8000-000000000001', title: 'CS101 Continuous Assessment 1', type: ExamType.CONTINUOUS_ASSESSMENT, course: 'CS101', weightPct: 15, maxMarks: 100, date: '2026-02-18' },
    { id: 'a1000000-0000-4000-8000-000000000002', title: 'CS101 Continuous Assessment 2', type: ExamType.CONTINUOUS_ASSESSMENT, course: 'CS101', weightPct: 15, maxMarks: 100, date: '2026-03-25' },
    { id: 'a1000000-0000-4000-8000-000000000003', title: 'CS101 Midterm Examination', type: ExamType.MIDTERM, course: 'CS101', weightPct: 20, maxMarks: 100, date: '2026-03-10' },
    { id: 'a1000000-0000-4000-8000-000000000004', title: 'CS101 Final Examination', type: ExamType.FINAL, course: 'CS101', weightPct: 50, maxMarks: 100, date: '2026-05-12' },
    { id: 'a1000000-0000-4000-8000-000000000005', title: 'CS210 Midterm Examination', type: ExamType.MIDTERM, course: 'CS210', weightPct: 30, maxMarks: 100, date: '2026-03-12' },
    { id: 'a1000000-0000-4000-8000-000000000006', title: 'CS210 Final Examination', type: ExamType.FINAL, course: 'CS210', weightPct: 70, maxMarks: 100, date: '2026-05-14' },
    { id: 'a1000000-0000-4000-8000-000000000007', title: 'MATH101 Midterm Examination', type: ExamType.MIDTERM, course: 'MATH101', weightPct: 30, maxMarks: 100, date: '2026-03-11' },
    { id: 'a1000000-0000-4000-8000-000000000008', title: 'MATH101 Final Examination', type: ExamType.FINAL, course: 'MATH101', weightPct: 70, maxMarks: 100, date: '2026-05-13' },
    { id: 'a1000000-0000-4000-8000-000000000009', title: 'ENG101 Practical Essay', type: ExamType.PRACTICAL, course: 'ENG101', weightPct: 40, maxMarks: 100, date: '2026-03-18' },
    { id: 'a1000000-0000-4000-8000-00000000000a', title: 'ENG101 Final Examination', type: ExamType.FINAL, course: 'ENG101', weightPct: 60, maxMarks: 100, date: '2026-05-15' },
  ];

  const examRows: { id: string; courseId: string }[] = [];
  for (const e of examDefs) {
    const course = byCode.get(e.course);
    if (!course) continue;
    const template = await prisma.examTemplate.findUnique({ where: { type: e.type } });
    const row = await prisma.exam.upsert({
      where: { id: e.id },
      update: { weightPct: e.weightPct, maxMarks: e.maxMarks, status: ExamStatus.COMPLETED, templateId: template?.id ?? null },
      create: {
        id: e.id,
        title: e.title,
        type: e.type,
        courseId: course.id,
        semesterId: semester?.id,
        weightPct: e.weightPct,
        maxMarks: e.maxMarks,
        date: new Date(`${e.date}T09:00:00Z`),
        status: ExamStatus.COMPLETED,
        createdBy: actorId,
        templateId: template?.id ?? null,
      },
    });
    examRows.push({ id: row.id, courseId: course.id });
  }

  const enrolledByCourse = new Map<string, string[]>();
  const enrollments = await prisma.studentEnrollment.findMany({
    where: { status: 'REGISTERED' },
    select: { studentProfileId: true, courseId: true },
  });
  for (const en of enrollments) {
    const list = enrolledByCourse.get(en.courseId) ?? [];
    list.push(en.studentProfileId);
    enrolledByCourse.set(en.courseId, list);
  }

  const scoreFor = (studentIdx: number, salt: number) => Math.round(52 + ((studentIdx * 17 + salt * 29) % 46));

  for (const exam of examRows) {
    const roster = enrolledByCourse.get(exam.courseId) ?? [];
    for (let i = 0; i < roster.length; i++) {
      const profileId = roster[i];
      const salt = exam.id.length + i;
      await prisma.examMark.upsert({
        where: { examId_studentProfileId: { examId: exam.id, studentProfileId: profileId } },
        update: { score: scoreFor(i, salt) },
        create: { examId: exam.id, studentProfileId: profileId, score: scoreFor(i, salt), enteredBy: actorId },
      });
    }
  }

  const enrolledMap = new Map<string, Set<string>>();
  for (const en of enrollments) {
    const s = enrolledMap.get(en.courseId) ?? new Set<string>();
    s.add(en.studentProfileId);
    enrolledMap.set(en.courseId, s);
  }

  const courseGradeSpec: { course: string; scale: number[] }[] = [
    { course: 'CS101', scale: [0.02, 0.05, 0.03] },
    { course: 'CS210', scale: [0.05, 0.08, 0.06] },
    { course: 'MATH101', scale: [0.03, 0.06, 0.04] },
    { course: 'ENG101', scale: [0.04, 0.07, 0.05] },
  ];

  for (const spec of courseGradeSpec) {
    const course = byCode.get(spec.course);
    if (!course) continue;
    const roster = [...(enrolledMap.get(course.id) ?? [])];
    for (let i = 0; i < roster.length; i++) {
      const base = 58 + ((i * 19 + spec.course.length * 7) % 38);
      const raw = Math.min(99, Math.round(base - spec.scale[i % spec.scale.length] * 18));
      const { grade, points } = seedGradeFromScore(raw);
      await prisma.assessmentGrade.upsert({
        where: { studentProfileId_courseId_semesterId: { studentProfileId: roster[i], courseId: course.id, semesterId: semester?.id ?? '' } },
        update: { total: raw, grade, points, status: GradeStatus.PUBLISHED },
        create: {
          studentProfileId: roster[i],
          courseId: course.id,
          semesterId: semester?.id,
          semesterName: semester?.name ?? 'Spring 2026',
          continuousScore: Math.round(raw * 0.3),
          midtermScore: Math.round(raw * 0.2),
          finalScore: Math.round(raw * 0.5),
          practicalScore: 0,
          total: raw,
          grade,
          points,
          status: GradeStatus.PUBLISHED,
          approvedBy: actorId,
          approvedAt: new Date('2026-05-20T10:00:00Z'),
          publishedBy: actorId,
          publishedAt: new Date('2026-05-22T10:00:00Z'),
        },
      });
    }
  }

  console.log('  examinations: exams=10, marks + published assessment grades');
}

async function seedAdmissions() {
  const cs = await prisma.program.findFirst({ where: { code: 'BSC-CS' } });
  const csId = cs?.id ?? undefined;

  const apps = [
    { reference: 'APP-2026-00001', email: 'grace.hart@example.com', firstName: 'Grace', lastName: 'Hart', source: 'ONLINE' as const, status: 'PENDING' as const },
    { reference: 'APP-2026-00002', email: 'james.otto@example.com', firstName: 'James', lastName: 'Otto', source: 'DIRECT' as const, status: 'REVIEWING' as const },
  ];

  for (const app of apps) {
    await prisma.admissionApplication.upsert({
      where: { reference: app.reference },
      update: { programId: csId, email: app.email, firstName: app.firstName, lastName: app.lastName, source: app.source, status: app.status, intakeYear: '2026' },
      create: { ...app, programId: csId, intakeYear: '2026', previousSchool: 'Highland Secondary School', year: 1 },
    });
  }
  console.log('  admission applications: 2');
}

async function seedAcademicManagement(marie: UserWithId, alice: UserWithId, bob: UserWithId) {
  const faculty = await prisma.faculty.upsert({
    where: { code: 'FST' },
    update: {},
    create: { code: 'FST', name: 'Faculty of Science & Technology', dean: 'Dr. Ada Lovelace' },
  });

  const itDept = await prisma.department.upsert({
    where: { code: 'IT' },
    update: {},
    create: { code: 'IT', name: 'Department of Information Technology', facultyId: faculty.id, head: 'Dr. Grace Hopper' },
  });
  const mathDept = await prisma.department.upsert({
    where: { code: 'MATH' },
    update: {},
    create: { code: 'MATH', name: 'Department of Mathematics', facultyId: faculty.id, head: 'Dr. Carl Gauss' },
  });

  const csProgram = await prisma.program.upsert({
    where: { code: 'BSC-CS' },
    update: {},
    create: {
      code: 'BSC-CS',
      name: 'Bachelor of Science in Computer Science',
      departmentId: itDept.id,
      level: ProgramLevel.BACHELORS,
      durationYears: 4,
      creditRequirement: 120,
    },
  });

  const category = await prisma.courseCategory.upsert({
    where: { code: 'CORE' },
    update: {},
    create: { code: 'CORE', name: 'Core', description: 'Core programme courses' },
  });
  const electiveCat = await prisma.courseCategory.upsert({
    where: { code: 'ELECTIVE' },
    update: {},
    create: { code: 'ELECTIVE', name: 'Elective', description: 'Optional courses' },
  });

  // Assign faculty + department + category to existing seeded courses
  const courseCodes = ['CS101', 'CS210', 'MATH101', 'ENG101'];
  for (const code of courseCodes) {
    const deptId = code === 'MATH101' ? mathDept.id : itDept.id;
    const catId = code === 'ENG101' ? electiveCat.id : category.id;
    await prisma.course.updateMany({
      where: { code },
      data: { facultyId: faculty.id, departmentId: deptId, courseCategoryId: catId },
    });
  }

  // Curriculum for BSc Computer Science
  const csCourses = await prisma.course.findMany({ where: { code: { in: ['CS101', 'CS210', 'MATH101'] } } });
  for (const c of csCourses) {
    await prisma.programCourse.upsert({
      where: { programId_courseId: { programId: csProgram.id, courseId: c.id } },
      update: { required: true, year: 1 },
      create: { programId: csProgram.id, courseId: c.id, required: true, year: 1 },
    });
  }

  // Academic year + semester
  const ay = await prisma.academicYear.upsert({
    where: { name: '2025/2026' },
    update: {},
    create: { name: '2025/2026', startDate: new Date('2025-09-01'), endDate: new Date('2026-08-31'), isCurrent: true },
  });
  await prisma.semester.upsert({
    where: { code: 'SPRING-2026' },
    update: {},
    create: {
      name: 'Spring 2026',
      code: 'SPRING-2026',
      academicYearId: ay.id,
      startDate: new Date('2026-01-15'),
      endDate: new Date('2026-06-30'),
      registrationDeadline: new Date('2026-02-15'),
      isActive: true,
    },
  });

  // Link students to the BSc CS program
  for (const s of [marie, alice, bob]) {
    await prisma.studentProfile.update({
      where: { userId: s.id },
      data: { programId: csProgram.id },
    });
  }

  // Mark existing enrollments as registered via the active semester
  const semester = await prisma.semester.findUniqueOrThrow({ where: { code: 'SPRING-2026' } });
  await prisma.studentEnrollment.updateMany({
    where: { status: RegistrationStatus.REGISTERED },
    data: { semesterId: semester.id, semester: 'Spring 2026' },
  });

  console.log('Academic management: faculties, departments, programs, categories, curriculum, year, semester');
}

async function seedAcademicData(marie: UserWithId, alice: UserWithId, bob: UserWithId) {
  const terms = ['Fall 2025', 'Spring 2026'];

  const courseDefs = [
    { code: 'CS101', title: 'Intro to Computer Science', credits: 3, department: 'Information Technology', lecturer: 'Dr. Edwin Hubble', semester: 'Spring 2026' },
    { code: 'CS210', title: 'Data Structures & Algorithms', credits: 4, department: 'Information Technology', lecturer: 'Dr. Grace Hopper', semester: 'Spring 2026' },
    { code: 'MATH101', title: 'Calculus I', credits: 3, department: 'Mathematics', lecturer: 'Dr. Carl Gauss', semester: 'Spring 2026' },
    { code: 'ENG101', title: 'Academic Writing', credits: 2, department: 'Arts & Humanities', lecturer: 'Prof. Ada Lovelace', semester: 'Spring 2026' },
  ];

  const courses = new Map<string, string>();
  for (const c of courseDefs) {
    const row = await prisma.course.upsert({
      where: { code: c.code },
      update: { title: c.title, credits: c.credits, department: c.department, lecturer: c.lecturer, semester: c.semester },
      create: { ...c },
    });
    courses.set(c.code, row.id);
  }

  const students = new Map<string, string>([
    [marie.id, 'STU-2026-0001'],
    [alice.id, 'STU-2026-0002'],
    [bob.id, 'STU-2026-0003'],
  ]);

  // Enrollments
  const enrollSpec: Record<string, { classes: string[]; class?: string }> = {
    'STU-2026-0001': { classes: ['CS101', 'CS210', 'MATH101', 'ENG101'], class: 'A' },
    'STU-2026-0002': { classes: ['CS101', 'CS210', 'MATH101'], class: 'A' },
    'STU-2026-0003': { classes: ['CS101', 'MATH101', 'ENG101'], class: 'B' },
  };

  for (const [sid, spec] of Object.entries(enrollSpec)) {
    const p = await prisma.studentProfile.findUniqueOrThrow({ where: { studentId: sid } });
    for (const code of spec.classes) {
      await prisma.studentEnrollment.upsert({
        where: { studentProfileId_courseId: { studentProfileId: p.id, courseId: courses.get(code)! } },
        update: { class: spec.class },
        create: {
          studentProfileId: p.id,
          courseId: courses.get(code)!,
          semester: terms[1],
          class: spec.class,
        },
      });
    }
  }

  const marieProfile = await prisma.studentProfile.findUniqueOrThrow({ where: { userId: marie.id } });

  // Assignments (CS101)
  const asgDefs = [
    { id: 'assignment-cs101-1', title: 'Assignment 1: Hello World', due: new Date('2026-02-15'), max: 100 },
    { id: 'assignment-cs101-2', title: 'Assignment 2: Conditionals', due: new Date('2026-03-01'), max: 100 },
    { id: 'assignment-cs101-3', title: 'Assignment 3: Loops & Functions', due: new Date('2026-03-20'), max: 100, class: 'A' },
  ];
  for (const a of asgDefs) {
    await prisma.assignment.upsert({
      where: { id: a.id },
      update: { title: a.title, dueAt: a.due, maxMarks: a.max, class: a.class ?? null },
      create: { id: a.id, courseId: courses.get('CS101')!, title: a.title, dueAt: a.due, maxMarks: a.max, class: a.class },
    });
  }

  // Marie's submissions for the first two assignments
  await prisma.assignmentSubmission.upsert({
    where: {
      assignmentId_studentProfileId: { assignmentId: 'assignment-cs101-1', studentProfileId: marieProfile.id },
    },
    update: { status: SubmissionStatus.GRADED, grade: 95, feedback: 'Excellent work.', submittedAt: new Date('2026-02-10') },
    create: {
      assignmentId: 'assignment-cs101-1',
      studentProfileId: marieProfile.id,
      content: 'Submitted via repository.',
      status: SubmissionStatus.GRADED,
      grade: 95,
      feedback: 'Excellent work.',
      submittedAt: new Date('2026-02-10'),
    },
  });
  await prisma.assignmentSubmission.upsert({
    where: {
      assignmentId_studentProfileId: { assignmentId: 'assignment-cs101-2', studentProfileId: marieProfile.id },
    },
    update: {},
    create: {
      assignmentId: 'assignment-cs101-2',
      studentProfileId: marieProfile.id,
      status: SubmissionStatus.NOT_SUBMITTED,
    },
  });

  // Results & attendance & fees & notifications for marie
  const resultSpec = [
    { code: 'CS101', score: 88, grade: 'A', points: 4.0 },
    { code: 'CS210', score: 92, grade: 'A', points: 4.0 },
    { code: 'MATH101', score: 76, grade: 'B', points: 3.0 },
    { code: 'ENG101', score: 84, grade: 'A-', points: 3.7 },
  ];
  for (const r of resultSpec) {
    await prisma.courseResult.upsert({
      where: { studentProfileId_courseId: { studentProfileId: marieProfile.id, courseId: courses.get(r.code)! } },
      update: {},
      create: { studentProfileId: marieProfile.id, courseId: courses.get(r.code)!, semester: terms[1], score: r.score, grade: r.grade, points: r.points },
    });
  }

  // Attendance (last ~4 sessions for CS101 for each enrolled student date)
  const attendanceRows: { code: string; sid: string; date: Date; status: AttendanceStatus }[] = [
    { code: 'CS101', sid: 'STU-2026-0001', date: new Date('2026-03-02'), status: AttendanceStatus.PRESENT },
    { code: 'CS101', sid: 'STU-2026-0001', date: new Date('2026-03-04'), status: AttendanceStatus.PRESENT },
    { code: 'CS101', sid: 'STU-2026-0001', date: new Date('2026-03-06'), status: AttendanceStatus.LATE },
    { code: 'CS101', sid: 'STU-2026-0001', date: new Date('2026-03-09'), status: AttendanceStatus.PRESENT },
    { code: 'CS101', sid: 'STU-2026-0001', date: new Date('2026-03-11'), status: AttendanceStatus.ABSENT },
    { code: 'CS101', sid: 'STU-2026-0002', date: new Date('2026-03-02'), status: AttendanceStatus.PRESENT },
    { code: 'CS101', sid: 'STU-2026-0002', date: new Date('2026-03-04'), status: AttendanceStatus.PRESENT },
    { code: 'CS101', sid: 'STU-2026-0002', date: new Date('2026-03-06'), status: AttendanceStatus.PRESENT },
    { code: 'CS101', sid: 'STU-2026-0002', date: new Date('2026-03-09'), status: AttendanceStatus.PRESENT },
    { code: 'CS101', sid: 'STU-2026-0002', date: new Date('2026-03-11'), status: AttendanceStatus.LATE },
    { code: 'CS101', sid: 'STU-2026-0003', date: new Date('2026-03-02'), status: AttendanceStatus.ABSENT },
    { code: 'CS101', sid: 'STU-2026-0003', date: new Date('2026-03-04'), status: AttendanceStatus.PRESENT },
    { code: 'CS101', sid: 'STU-2026-0003', date: new Date('2026-03-06'), status: AttendanceStatus.PRESENT },
    { code: 'CS101', sid: 'STU-2026-0003', date: new Date('2026-03-09'), status: AttendanceStatus.PRESENT },
    { code: 'CS101', sid: 'STU-2026-0003', date: new Date('2026-03-11'), status: AttendanceStatus.PRESENT },
  ];
  for (const row of attendanceRows) {
    const p = await prisma.studentProfile.findUniqueOrThrow({ where: { studentId: row.sid } });
    const courseId = courses.get(row.code);
    if (!courseId) continue;
    const d0 = new Date(row.date);
    d0.setHours(12, 0, 0, 0);
    await prisma.attendanceRecord.upsert({
      where: { studentProfileId_courseId_date: { studentProfileId: p.id, courseId, date: d0 } },
      update: {},
      create: { studentProfileId: p.id, courseId, date: d0, status: row.status },
    });
  }

  // Fees (invoices + payment) for marie
  await prisma.invoice.upsert({
    where: { id: 'invoice-marie-1' },
    update: {},
    create: {
      id: 'invoice-marie-1',
      studentProfileId: marieProfile.id,
      item: 'Semester Tuition',
      description: 'Spring 2026 tuition',
      amount: 2500,
      paidAmount: 2500,
      dueDate: new Date('2026-04-30'),
      status: InvoiceStatus.PAID,
      payments: { create: { amount: 2500, method: PaymentMethod.CARD, ref: 'PAY-1001', paidAt: new Date('2026-01-15') } },
    },
  });
  await prisma.invoice.upsert({
    where: { id: 'invoice-marie-2' },
    update: {},
    create: {
      id: 'invoice-marie-2',
      studentProfileId: marieProfile.id,
      item: 'Residence Fee',
      description: 'On-campus accommodation',
      amount: 1200,
      paidAmount: 400,
      dueDate: new Date('2026-05-15'),
      status: InvoiceStatus.PARTIALLY_PAID,
      payments: { create: { amount: 400, method: PaymentMethod.MOBILE_MONEY, ref: 'PAY-1002', paidAt: new Date('2026-02-02') } },
    },
  });
  await prisma.invoice.upsert({
    where: { id: 'invoice-marie-3' },
    update: {},
    create: {
      id: 'invoice-marie-3',
      studentProfileId: marieProfile.id,
      item: 'IT Lab Fee',
      description: 'Computer lab levy',
      amount: 300,
      paidAmount: 0,
      dueDate: new Date('2026-03-30'),
      status: InvoiceStatus.PENDING,
    },
  });

  // Notifications for marie
  const notes = [
    { id: 'note-marie-1', type: NotificationType.SCHEDULE, title: 'Class rescheduled', message: 'CS210 moves to Tue/Fri at 10:00 starting next week.' },
    { id: 'note-marie-2', type: NotificationType.ACADEMIC, title: 'New assignment posted', message: 'Assignment 3 for CS101 is now available.', link: '/student/assignments' },
    { id: 'note-marie-3', type: NotificationType.FEES, title: 'Payment currently due', message: 'Lab fee of $300 is due by Mar 30.' },
    { id: 'note-marie-4', type: NotificationType.RESULT, title: 'Semester results published', message: 'Spring semester results are available in the portal.' },
  ];
  for (const n of notes) {
    await prisma.studentNotification.upsert({
      where: { id: n.id },
      update: { title: n.title, message: n.message, link: n.link, type: n.type },
      create: { id: n.id, studentProfileId: marieProfile.id, type: n.type, title: n.title, message: n.message, link: n.link },
    });
  }

  console.log('Academic data: courses, enrollments, attendance, assignments, results, invoices, notifications');
}

async function seedStudentData(marie: UserWithId, alice: UserWithId, bob: UserWithId) {
  const mainCampus = await prisma.campus.findUniqueOrThrow({ where: { id: 'campus-main' } });
  const eastCampus = await prisma.campus.upsert({
    where: { id: 'campus-east' },
    update: {},
    create: {
      id: 'campus-east',
      name: 'East Campus',
      shortName: 'EAST',
      address: '2 Innovation Drive, Science Park',
      active: true,
    },
  });

  const profiles = [
    {
      userId: marie.id,
      studentId: 'STU-2026-0001',
      program: 'BSc Computer Science',
      department: 'Information Technology',
      yearOfStudy: 3,
      currentGpa: 3.8,
      gender: StudentGender.FEMALE,
      enrollmentDate: new Date('2023-09-01'),
      dateOfBirth: new Date('2003-04-12'),
    },
    {
      userId: alice.id,
      studentId: 'STU-2026-0002',
      program: 'BSc Computer Science',
      department: 'Information Technology',
      yearOfStudy: 2,
      currentGpa: 3.9,
      gender: StudentGender.FEMALE,
      enrollmentDate: new Date('2024-09-01'),
      dateOfBirth: new Date('2004-08-30'),
    },
    {
      userId: bob.id,
      studentId: 'STU-2026-0003',
      program: 'BEng Software Engineering',
      department: 'Information Technology',
      yearOfStudy: 1,
      currentGpa: 3.2,
      gender: StudentGender.MALE,
      enrollmentDate: new Date('2025-09-01'),
      dateOfBirth: new Date('2005-01-15'),
    },
  ];

  for (const s of profiles) {
    await prisma.studentProfile.upsert({
      where: { studentId: s.studentId },
      update: { ...s, campusId: mainCampus.id },
      create: {
        ...s,
        campusId: mainCampus.id,
        status: StudentStatus.ACTIVE,
        userId: s.userId,
      },
    });
  }

  const marieProfile = await prisma.studentProfile.findUniqueOrThrow({ where: { userId: marie.id } });

  await prisma.guardian.upsert({
    where: { id: 'guardian-marie-1' },
    update: {},
    create: {
      id: 'guardian-marie-1',
      studentProfileId: marieProfile.id,
      name: 'Evelyn Curie',
      relationship: 'Mother',
      phone: '+1-555-0101',
      email: 'evelyn@example.com',
      primaryContact: true,
    },
  });

  await prisma.studentDocument.upsert({
    where: { id: 'doc-marie-birth' },
    update: {},
    create: {
      id: 'doc-marie-birth',
      studentProfileId: marieProfile.id,
      name: 'Birth Certificate',
      category: DocumentCategory.BIRTH_CERTIFICATE,
      mimeType: 'application/pdf',
      size: 204800,
      verified: true,
    },
  });

  await prisma.medicalRecord.upsert({
    where: { studentProfileId: marieProfile.id },
    update: {},
    create: {
      studentProfileId: marieProfile.id,
      bloodGroup: 'A+',
      conditions: [],
      allergies: ['Penicillin'],
      medications: [],
      immunizations: ['Hepatitis B', 'Tetanus'],
      emergencyName: 'Evelyn Curie',
      emergencyPhone: '+48-555-0101',
      emergencyRelation: 'Mother',
    },
  });

  await prisma.studentTransfer.upsert({
    where: { id: 'transfer-marie-1' },
    update: {},
    create: {
      id: 'transfer-marie-1',
      studentProfileId: marieProfile.id,
      fromCampusId: mainCampus.id,
      toCampusId: eastCampus.id,
      reason: 'Requested programme specialisation',
      status: 'PENDING',
    },
  });

  await prisma.studentSuspension.upsert({
    where: { id: 'suspension-marie-1' },
    update: {},
    create: {
      id: 'suspension-marie-1',
      studentProfileId: marieProfile.id,
      reason: 'Temporary medical leave',
      status: SuspensionStatus.REVOKED,
      startDate: new Date('2025-01-10'),
      endDate: new Date('2025-02-10'),
      revokedAt: new Date('2025-02-09'),
    },
  });

  console.log('Student data: 3 profiles, guardian, document, medical, transfer, suspension');
}

async function seedFinance(marie: UserWithId, alice: UserWithId, bob: UserWithId) {
  const program = await prisma.program.findFirst({ where: { code: 'BSC-CS' } });
  const programId = program?.id ?? undefined;
  const campus = await prisma.campus.findUnique({ where: { id: 'campus-main' } });
  const semester = await prisma.semester.findFirst({ where: { isActive: true } });

  // Fee structures
  const feeDefs = [
    { id: 'fee-tuition', code: 'TUITION-BSC-CS', name: 'Tuition Fee', type: FeeType.TUITION, amount: 2500, applyTo: FeeApplyTo.PROGRAM, programId },
    { id: 'fee-registration', code: 'REGISTRATION', name: 'Registration Fee', type: FeeType.REGISTRATION, amount: 150, applyTo: FeeApplyTo.ALL },
    { id: 'fee-accommodation', code: 'ACCOMMODATION', name: 'Accommodation Fee', type: FeeType.ACCOMMODATION, amount: 1200, applyTo: FeeApplyTo.CAMPUS, campusId: campus?.id },
    { id: 'fee-lab', code: 'IT-LAB', name: 'IT Lab Fee', type: FeeType.LAB, amount: 300, applyTo: FeeApplyTo.PROGRAM, programId },
    { id: 'fee-library', code: 'LIBRARY', name: 'Library Levy', type: FeeType.LIBRARY, amount: 80, applyTo: FeeApplyTo.ALL },
  ];
  for (const f of feeDefs) {
    const { id, ...rest } = f;
    await prisma.feeStructure.upsert({
      where: { id },
      update: rest,
      create: { id, ...rest },
    });
  }

  // Discounts
  const discountDefs = [
    { id: 'disc-sibling', code: 'SIBLING-10', name: 'Sibling Discount', type: DiscountType.PERCENTAGE, value: 10, applyTo: FeeApplyTo.ALL },
    { id: 'disc-early', code: 'EARLY-200', name: 'Early Payment Discount', type: DiscountType.FIXED, value: 200, applyTo: FeeApplyTo.ALL },
    { id: 'disc-sports', code: 'SPORTS-25', name: 'Sports Bursary', type: DiscountType.PERCENTAGE, value: 25, applyTo: FeeApplyTo.DEPARTMENT },
  ];
  for (const d of discountDefs) {
    const { id, ...rest } = d;
    await prisma.discount.upsert({ where: { id }, update: rest, create: { id, ...rest } });
  }

  // Scholarships
  const scholarshipDefs = [
    { id: 'sch-merit', code: 'SCH-MERIT-001', name: 'Merit Scholarship', type: ScholarshipType.MERIT, amount: 1000 },
    { id: 'sch-need', code: 'SCH-NEED-002', name: 'Need-Based Bursary', type: ScholarshipType.NEED_BASED, amount: 800 },
    { id: 'sch-sports', code: 'SCH-SPORTS-003', name: 'Sports Excellence', type: ScholarshipType.SPORTS, amount: 600 },
    { id: 'sch-govt', code: 'SCH-GOVT-004', name: 'Government Sponsorship', type: ScholarshipType.GOVERNMENT, amount: 2000 },
  ];
  for (const s of scholarshipDefs) {
    await prisma.scholarship.upsert({
      where: { id: s.id },
      update: { name: s.name, type: s.type, amount: s.amount },
      create: s,
    });
  }

  // Awards for Marie & Alice
  const marieProfile = await prisma.studentProfile.findUniqueOrThrow({ where: { userId: marie.id } });
  const aliceProfile = await prisma.studentProfile.findUniqueOrThrow({ where: { userId: alice.id } });
  await prisma.studentAward.upsert({
    where: { studentProfileId_scholarshipId: { studentProfileId: marieProfile.id, scholarshipId: 'sch-merit' } },
    update: {},
    create: { studentProfileId: marieProfile.id, scholarshipId: 'sch-merit', amount: 1000, status: ScholarshipStatus.ACTIVE },
  });
  await prisma.studentAward.upsert({
    where: { studentProfileId_scholarshipId: { studentProfileId: aliceProfile.id, scholarshipId: 'sch-merit' } },
    update: {},
    create: { studentProfileId: aliceProfile.id, scholarshipId: 'sch-merit', amount: 1000, status: ScholarshipStatus.ACTIVE },
  });

  // Tuition charges (with discounts / scholarships) + linked invoices
  const bobProfile = await prisma.studentProfile.findUniqueOrThrow({ where: { userId: bob.id } });
  const tuitionDefs = [
    {
      id: 'tuition-marie-1',
      profileId: marieProfile.id,
      item: 'Semester Tuition',
      amount: 2500,
      discountAmount: 250,
      scholarshipAmount: 1000,
      paidAmount: 1250,
      dueDate: new Date('2026-04-30'),
      status: InvoiceStatus.PARTIALLY_PAID,
    },
    {
      id: 'tuition-marie-2',
      profileId: marieProfile.id,
      item: 'Accommodation Fee',
      amount: 1200,
      discountAmount: 0,
      scholarshipAmount: 0,
      paidAmount: 400,
      dueDate: new Date('2026-05-15'),
      status: InvoiceStatus.PARTIALLY_PAID,
    },
    {
      id: 'tuition-bob-1',
      profileId: bobProfile.id,
      item: 'Semester Tuition',
      amount: 2500,
      discountAmount: 0,
      scholarshipAmount: 0,
      paidAmount: 0,
      dueDate: new Date('2026-04-30'),
      status: InvoiceStatus.PENDING,
    },
  ];
  for (const t of tuitionDefs) {
    const existing = await prisma.tuition.findUnique({ where: { id: t.id } });
    const netAmount = Math.max(0, t.amount - t.discountAmount - t.scholarshipAmount);
    if (existing) {
      await prisma.tuition.update({
        where: { id: t.id },
        data: { netAmount, paidAmount: t.paidAmount, status: t.status, dueDate: t.dueDate },
      });
      continue;
    }
    const tuition = await prisma.tuition.create({
      data: {
        id: t.id,
        studentProfileId: t.profileId,
        semesterId: semester?.id,
        item: t.item,
        amount: t.amount,
        discountAmount: t.discountAmount,
        scholarshipAmount: t.scholarshipAmount,
        netAmount,
        paidAmount: t.paidAmount,
        status: t.status,
        dueDate: t.dueDate,
      },
    });
    const invoice = await prisma.invoice.create({
      data: {
        studentProfileId: t.profileId,
        semesterId: semester?.id,
        feeType: FeeType.TUITION,
        item: t.item,
        amount: netAmount,
        paidAmount: t.paidAmount,
        dueDate: t.dueDate,
        status: t.status,
        payments: t.paidAmount > 0 ? { create: { amount: t.paidAmount, method: PaymentMethod.MOBILE_MONEY } } : undefined,
      },
    });
    await prisma.tuition.update({ where: { id: tuition.id }, data: { invoiceId: invoice.id } });
  }

  // Employees (linked to staff user accounts)
  const adminUser = await prisma.user.findUnique({ where: { email: 'admin@university.edu' } });
  const registrarUser = await prisma.user.findUnique({ where: { email: 'registrar@university.edu' } });
  const lecturerUser = await prisma.user.findUnique({ where: { email: 'lecturer@university.edu' } });
  const employeeDefs = [
    { id: 'emp-001', employeeId: 'EMP-001', userId: adminUser?.id, firstName: 'Ada', lastName: 'Lovelace', designation: 'Institution Administrator', department: 'Administration', baseSalary: 45000 },
    { id: 'emp-002', employeeId: 'EMP-002', userId: lecturerUser?.id, firstName: 'Edwin', lastName: 'Hubble', designation: 'Lecturer', department: 'Information Technology', baseSalary: 55000 },
    { id: 'emp-003', employeeId: 'EMP-003', userId: registrarUser?.id, firstName: 'Grace', lastName: 'Hopper', designation: 'Registrar', department: 'Registry', baseSalary: 60000 },
  ];
  for (const e of employeeDefs) {
    const { id, userId, ...rest } = e;
    await prisma.employee.upsert({
      where: { id },
      update: rest,
      create: { id, ...rest, campusId: campus?.id, userId: userId ?? undefined },
    });
  }

  // Payroll run (draft)
  await prisma.payrollRun.upsert({
    where: { id: 'payroll-run-2026-08' },
    update: {},
    create: {
      id: 'payroll-run-2026-08',
      title: 'August 2026 Payroll',
      period: '2026-08',
      status: PayrollStatus.DRAFT,
      items: {
        create: [
          { employeeId: 'emp-001', basicPay: 45000, netPay: 45000 },
          { employeeId: 'emp-002', basicPay: 55000, netPay: 55000 },
          { employeeId: 'emp-003', basicPay: 60000, netPay: 60000 },
        ],
      },
    },
  });

  // Expenses
  const expenseDefs = [
    { id: 'exp-001', category: ExpenseCategory.UTILITIES, description: 'Electricity bill — Block A', amount: 1850, status: ExpenseStatus.PAID, paidAt: new Date('2026-07-05') },
    { id: 'exp-002', category: ExpenseCategory.RENT, description: 'Off-campus annex rent', amount: 4200, status: ExpenseStatus.APPROVED },
    { id: 'exp-003', category: ExpenseCategory.SUPPLIES, description: 'Office stationery restock', amount: 640, status: ExpenseStatus.DRAFT },
    { id: 'exp-004', category: ExpenseCategory.MAINTENANCE, description: 'Lab computer repairs', amount: 2100, status: ExpenseStatus.PAID, paidAt: new Date('2026-07-18') },
  ];
  for (const x of expenseDefs) {
    const { id, ...rest } = x;
    await prisma.expense.upsert({ where: { id }, update: rest, create: { id, ...rest } });
  }

  console.log('Finance: fee structures, discounts, scholarships, awards, tuitions, employees, payroll, expenses');
}

async function seedHr(marie: UserWithId, alice: UserWithId, bob: UserWithId) {
  const adminUser = await prisma.user.findUnique({ where: { email: 'admin@university.edu' } });
  const hrUser = await prisma.user.findUnique({ where: { email: 'hr@university.edu' } });
  const campus = await prisma.campus.findUnique({ where: { id: 'campus-main' } });

  // HR fields on existing payroll employees + a dedicated HR officer employee
  await prisma.employee.upsert({
    where: { id: 'emp-001' },
    update: { hireDate: new Date('2021-01-10'), employmentType: EmploymentType.FULL_TIME, gender: StudentGender.FEMALE, nationalId: 'NID-1001' },
    create: { id: 'emp-001', employeeId: 'EMP-001', firstName: 'Ada', lastName: 'Lovelace', designation: 'Institution Administrator', department: 'Administration', baseSalary: 45000, hireDate: new Date('2021-01-10'), employmentType: EmploymentType.FULL_TIME, gender: StudentGender.FEMALE, nationalId: 'NID-1001' },
  });
  await prisma.employee.upsert({
    where: { id: 'emp-002' },
    update: { hireDate: new Date('2022-03-01'), employmentType: EmploymentType.FULL_TIME, gender: StudentGender.MALE, nationalId: 'NID-1002', managerId: 'emp-001' },
    create: { id: 'emp-002', employeeId: 'EMP-002', firstName: 'Edwin', lastName: 'Hubble', designation: 'Lecturer', department: 'Information Technology', baseSalary: 55000, hireDate: new Date('2022-03-01'), employmentType: EmploymentType.FULL_TIME, gender: StudentGender.MALE, nationalId: 'NID-1002', managerId: 'emp-001' },
  });
  await prisma.employee.upsert({
    where: { id: 'emp-003' },
    update: { hireDate: new Date('2020-08-15'), employmentType: EmploymentType.FULL_TIME, gender: StudentGender.FEMALE, nationalId: 'NID-1003', managerId: 'emp-001' },
    create: { id: 'emp-003', employeeId: 'EMP-003', firstName: 'Grace', lastName: 'Hopper', designation: 'Registrar', department: 'Registry', baseSalary: 60000, hireDate: new Date('2020-08-15'), employmentType: EmploymentType.FULL_TIME, gender: StudentGender.FEMALE, nationalId: 'NID-1003', managerId: 'emp-001' },
  });
  await prisma.employee.upsert({
    where: { id: 'emp-004' },
    update: {},
    create: {
      id: 'emp-004',
      employeeId: 'EMP-004',
      userId: hrUser?.id,
      firstName: 'Katherine',
      lastName: 'Johnson',
      email: 'hr@university.edu',
      designation: 'HR Officer',
      department: 'Human Resources',
      campusId: campus?.id,
      employmentType: EmploymentType.FULL_TIME,
      baseSalary: 52000,
      hireDate: new Date('2022-06-01'),
      gender: StudentGender.FEMALE,
      nationalId: 'NID-1004',
      managerId: 'emp-001',
      bankName: 'Equity Bank',
      bankAccount: '104523789012',
      bankBranch: 'Main Campus',
    },
  });

  // Contracts
  const contractDefs = [
    { id: 'ctr-001', contractNo: 'CTR-2026-001', employeeId: 'emp-001', title: 'Institution Administrator', startDate: new Date('2026-01-01'), endDate: new Date('2027-12-31'), salary: 45000, probationDays: 90, status: ContractStatus.ACTIVE, signedByEmployee: true, signedByEmployer: true },
    { id: 'ctr-002', contractNo: 'CTR-2026-002', employeeId: 'emp-002', title: 'Lecturer — Information Technology', startDate: new Date('2026-02-01'), endDate: new Date('2027-02-01'), salary: 55000, probationDays: 60, status: ContractStatus.ACTIVE, signedByEmployee: true, signedByEmployer: true },
    { id: 'ctr-003', contractNo: 'CTR-2026-003', employeeId: 'emp-003', title: 'Registrar', startDate: new Date('2026-01-01'), salary: 60000, probationDays: 90, status: ContractStatus.ACTIVE, signedByEmployee: true, signedByEmployer: true },
    { id: 'ctr-004', contractNo: 'CTR-2026-004', employeeId: 'emp-004', title: 'HR Officer', startDate: new Date('2026-05-01'), endDate: new Date('2026-10-31'), salary: 52000, probationDays: 90, status: ContractStatus.DRAFT, signedByEmployee: false, signedByEmployer: false },
  ];
  for (const c of contractDefs) {
    const { id, ...rest } = c;
    await prisma.contract.upsert({ where: { id }, update: rest, create: { id, ...rest } });
  }

  // Leave balances for 2026
  const balanceDefs = [
    { id: 'lb-001', employeeId: 'emp-001', year: 2026, type: LeaveType.ANNUAL, entitlement: 30, used: 4 },
    { id: 'lb-002', employeeId: 'emp-001', year: 2026, type: LeaveType.SICK, entitlement: 15, used: 2 },
    { id: 'lb-003', employeeId: 'emp-002', year: 2026, type: LeaveType.ANNUAL, entitlement: 30, used: 0 },
    { id: 'lb-004', employeeId: 'emp-003', year: 2026, type: LeaveType.ANNUAL, entitlement: 30, used: 6 },
    { id: 'lb-005', employeeId: 'emp-004', year: 2026, type: LeaveType.ANNUAL, entitlement: 30, used: 0 },
  ];
  for (const b of balanceDefs) {
    const { id, ...rest } = b;
    await prisma.leaveBalance.upsert({ where: { id }, update: rest, create: { id, ...rest } });
  }

  // Leave requests
  await prisma.leaveRequest.upsert({
    where: { id: 'leave-001' },
    update: {},
    create: {
      id: 'leave-001',
      employeeId: 'emp-001',
      type: LeaveType.ANNUAL,
      startDate: new Date('2026-07-20'),
      endDate: new Date('2026-07-24'),
      days: 4,
      reason: 'Family holiday',
      status: LeaveStatus.APPROVED,
      approvedBy: adminUser?.id,
      approvedAt: new Date('2026-07-01'),
    },
  });
  await prisma.leaveRequest.upsert({
    where: { id: 'leave-002' },
    update: {},
    create: {
      id: 'leave-002',
      employeeId: 'emp-002',
      type: LeaveType.ANNUAL,
      startDate: new Date('2026-09-07'),
      endDate: new Date('2026-09-11'),
      days: 5,
      reason: 'Conference attendance',
      status: LeaveStatus.PENDING,
    },
  });
  await prisma.leaveRequest.upsert({
    where: { id: 'leave-003' },
    update: {},
    create: {
      id: 'leave-003',
      employeeId: 'emp-003',
      type: LeaveType.SICK,
      startDate: new Date('2026-06-15'),
      endDate: new Date('2026-06-16'),
      days: 2,
      reason: 'Medical appointment',
      status: LeaveStatus.APPROVED,
      approvedBy: adminUser?.id,
      approvedAt: new Date('2026-06-10'),
    },
  });

  // Performance reviews
  const perfDefs = [
    { id: 'perf-001', employeeId: 'emp-001', period: '2026-H1', rating: PerformanceRating.EXCELLENT, score: 92, achievements: 'Streamlined admin reporting and oversaw new student intake.', improvements: 'Delegate more tasks.', status: PerformanceStatus.APPROVED, reviewedBy: adminUser?.id, reviewedAt: new Date('2026-07-15') },
    { id: 'perf-002', employeeId: 'emp-002', period: '2026-H1', rating: PerformanceRating.GOOD, score: 82, achievements: 'Delivered CS101 and CS201 on schedule with strong evaluations.', improvements: 'Publish more research.', status: PerformanceStatus.SUBMITTED, reviewedBy: adminUser?.id },
    { id: 'perf-003', employeeId: 'emp-003', period: '2026-H1', rating: PerformanceRating.GOOD, score: 84, achievements: 'Cleared transcript backlog and digitised records.', improvements: 'Improve turnaround for degree certificates.', status: PerformanceStatus.APPROVED, reviewedBy: adminUser?.id, reviewedAt: new Date('2026-07-12') },
  ];
  for (const p of perfDefs) {
    const { id, ...rest } = p;
    await prisma.performanceReview.upsert({ where: { id }, update: rest, create: { id, ...rest } });
  }

  // Job postings + applications
  await prisma.jobPosting.upsert({
    where: { id: 'job-001' },
    update: {},
    create: {
      id: 'job-001',
      title: 'Lecturer — Data Science',
      department: 'Information Technology',
      location: 'Main Campus',
      type: JobType.FULL_TIME,
      description: 'Teach undergraduate data science and machine learning courses.',
      requirements: 'Master’s degree in a related field; 2+ years teaching experience.',
      salaryMin: 48000,
      salaryMax: 62000,
      deadline: new Date('2026-09-30'),
      status: JobStatus.PUBLISHED,
      postedBy: hrUser?.id,
    },
  });
  await prisma.jobPosting.upsert({
    where: { id: 'job-002' },
    update: {},
    create: {
      id: 'job-002',
      title: 'Laboratory Technician',
      department: 'Science',
      location: 'Main Campus',
      type: JobType.PART_TIME,
      description: 'Support lab sessions and maintain equipment.',
      requirements: 'Diploma in laboratory science.',
      salaryMin: 20000,
      salaryMax: 26000,
      deadline: new Date('2026-10-15'),
      status: JobStatus.DRAFT,
      postedBy: hrUser?.id,
    },
  });

  await prisma.jobApplication.upsert({
    where: { id: 'app-001' },
    update: {},
    create: {
      id: 'app-001',
      jobPostingId: 'job-001',
      applicantName: 'Dana White',
      email: 'dana.white@example.com',
      phone: '+254 700 111 222',
      coverLetter: 'Strong background in applied statistics and Python.',
      status: ApplicationStatus.SHORTLISTED,
    },
  });
  await prisma.jobApplication.upsert({
    where: { id: 'app-002' },
    update: {},
    create: {
      id: 'app-002',
      jobPostingId: 'job-001',
      applicantName: 'Eli Otieno',
      email: 'eli.otieno@example.com',
      phone: '+254 733 444 555',
      coverLetter: 'Recent MSc graduate with industry experience in ML.',
      status: ApplicationStatus.REVIEWING,
    },
  });

  console.log('HR: employees, contracts, leave balances, leave requests, performance reviews, job postings, applications');
}

async function upsertUser(
  email: string,
  firstName: string,
  lastName: string,
  roleKeys: RoleKey[],
  campusId: string,
  passwordHash: string,
) {
  const roles = await prisma.role.findMany({ where: { key: { in: roleKeys } } });
  return prisma.user.upsert({
    where: { email },
    update: {
      roles: { set: roles.map((r) => ({ id: r.id })) },
      campusId,
      status: 'ACTIVE',
      emailVerified: true,
    },
    create: {
      email,
      passwordHash,
      firstName,
      lastName,
      campusId,
      status: 'ACTIVE',
      emailVerified: true,
      roles: { connect: roles.map((r) => ({ id: r.id })) },
    },
  });
}

async function seedLecturerMessages() {
  const lecturer = await prisma.user.findUnique({ where: { email: 'lecturer@university.edu' } });
  if (!lecturer) return;
  const marie = await prisma.studentProfile.findFirst({ where: { user: { email: 'student@university.edu' } } });
  const marieId = marie?.id;
  if (marieId) {
    const defs = [
      { subject: 'CS101 Assignment 3', body: 'Please submit Assignment 3 before the deadline. Let me know if you need help.' },
      { subject: 'Office hours', body: 'I moved this week\'s office hours to Thursday 14:00. You can drop by.' },
    ];
    for (let i = 0; i < defs.length; i++) {
      const id = `msg-lecturer-marie-${i + 1}`;
      await prisma.message.upsert({
        where: { id },
        update: { subject: defs[i].subject, body: defs[i].body },
        create: {
          id,
          senderId: lecturer.id,
          studentProfileId: marieId,
          subject: defs[i].subject,
          body: defs[i].body,
        },
      });
    }
  }
  console.log('Lecturer messaging: 2 messages to Marie');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });