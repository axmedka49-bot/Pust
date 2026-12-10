/**
 * Demo seed: 20 Somali-named students with FULL academic records:
 * - Multiple semesters (Fall 2024, Spring 2025, Fall 2025, Spring 2026)
 * - Course enrollments per semester
 * - Assignments + submissions + grades
 * - Exams + exam marks (midterm, final, CA)
 * - Assessment grades (published)
 * - Course results per semester
 * - Attendance records (10+ sessions per course)
 * - Invoices + payments per semester
 * - Semester enrollments
 *
 * Run:  npx ts-node prisma/seed-demo.ts
 */
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import {
  AttendanceStatus,
  ExamStatus,
  ExamType,
  FeeApplyTo,
  FeeType,
  GradeStatus,
  InvoiceStatus,
  PaymentMethod,
  ProgramLevel,
  RegistrationStatus,
  StudentGender,
  StudentStatus,
  SubmissionStatus,
} from '@prisma/client';

const prisma = new PrismaClient();
const PASSWORD = process.env.SEED_PASSWORD || 'ChangeMe123!';

// ──────────────────────────────────────────── 20 Somali students
const STUDENTS: {
  firstName: string;
  lastName: string;
  gender: StudentGender;
  dob: string;
  programIdx: number;
  yearOfStudy: number;
}[] = [
  { firstName: 'Abdi',      lastName: 'Mohamed',   gender: StudentGender.MALE,   dob: '2003-03-12', programIdx: 0, yearOfStudy: 2 },
  { firstName: 'Amina',     lastName: 'Hassan',    gender: StudentGender.FEMALE, dob: '2004-07-25', programIdx: 0, yearOfStudy: 1 },
  { firstName: 'Faadumo',   lastName: 'Ali',       gender: StudentGender.FEMALE, dob: '2003-11-08', programIdx: 0, yearOfStudy: 3 },
  { firstName: 'Mahad',     lastName: 'Osman',     gender: StudentGender.MALE,   dob: '2005-01-19', programIdx: 0, yearOfStudy: 1 },
  { firstName: 'Hodan',     lastName: 'Yusuf',     gender: StudentGender.FEMALE, dob: '2004-04-03', programIdx: 0, yearOfStudy: 2 },
  { firstName: 'Abdirahman',lastName: 'Farah',     gender: StudentGender.MALE,   dob: '2003-09-14', programIdx: 1, yearOfStudy: 3 },
  { firstName: 'Sahra',     lastName: 'Adan',      gender: StudentGender.FEMALE, dob: '2004-12-30', programIdx: 1, yearOfStudy: 1 },
  { firstName: 'Yusuf',     lastName: 'Abdi',      gender: StudentGender.MALE,   dob: '2003-06-22', programIdx: 1, yearOfStudy: 2 },
  { firstName: 'Nasra',     lastName: 'Omar',      gender: StudentGender.FEMALE, dob: '2005-02-17', programIdx: 1, yearOfStudy: 1 },
  { firstName: 'Hussein',   lastName: 'Warsame',   gender: StudentGender.MALE,   dob: '2004-08-05', programIdx: 1, yearOfStudy: 2 },
  { firstName: 'Ayan',      lastName: 'Jama',      gender: StudentGender.FEMALE, dob: '2003-10-11', programIdx: 2, yearOfStudy: 3 },
  { firstName: 'Mohamed',   lastName: 'Ismail',    gender: StudentGender.MALE,   dob: '2004-05-28', programIdx: 2, yearOfStudy: 2 },
  { firstName: 'Halimo',    lastName: 'Sheikh',    gender: StudentGender.FEMALE, dob: '2005-03-09', programIdx: 2, yearOfStudy: 1 },
  { firstName: 'Abdullahi', lastName: 'Hersi',     gender: StudentGender.MALE,   dob: '2003-12-20', programIdx: 2, yearOfStudy: 2 },
  { firstName: 'Ifrah',     lastName: 'Mohamud',   gender: StudentGender.FEMALE, dob: '2004-01-14', programIdx: 2, yearOfStudy: 1 },
  { firstName: 'Omar',      lastName: 'Abdikadir', gender: StudentGender.MALE,   dob: '2003-07-07', programIdx: 3, yearOfStudy: 3 },
  { firstName: 'Kowsar',    lastName: 'Nur',       gender: StudentGender.FEMALE, dob: '2004-09-18', programIdx: 3, yearOfStudy: 2 },
  { firstName: 'Liban',     lastName: 'Ahmed',     gender: StudentGender.MALE,   dob: '2005-04-23', programIdx: 3, yearOfStudy: 1 },
  { firstName: 'Zamzam',    lastName: 'Dahir',     gender: StudentGender.FEMALE, dob: '2004-06-10', programIdx: 3, yearOfStudy: 1 },
  { firstName: 'Jamal',     lastName: 'Elmi',      gender: StudentGender.MALE,   dob: '2003-02-02', programIdx: 3, yearOfStudy: 2 },
];

// ──────────────────────────────────────────── Programs
const PROGRAMS = [
  { code: 'BSC-CS',  name: 'Bachelor of Science in Computer Science',  deptIdx: 0 },
  { code: 'BSC-IT',  name: 'Bachelor of Science in Information Technology', deptIdx: 0 },
  { code: 'BA-BUS',  name: 'Bachelor of Arts in Business Administration', deptIdx: 1 },
  { code: 'BSC-ENG', name: 'Bachelor of Science in Engineering',       deptIdx: 2 },
];

const DEPARTMENTS = [
  { code: 'IT',   name: 'Department of Information Technology' },
  { code: 'BUS',  name: 'Department of Business Administration' },
  { code: 'ENG',  name: 'Department of Engineering' },
];

// Courses per program per year (year 1 and year 2 courses)
const COURSES: { code: string; title: string; credits: number; dept: string; programs: number[]; year: number }[] = [
  // Shared Y1
  { code: 'ENG101',  title: 'Academic Writing',              credits: 2, dept: 'Arts',       programs: [0,1,2,3], year: 1 },
  { code: 'MATH101', title: 'Calculus I',                    credits: 3, dept: 'Mathematics', programs: [0,1,3],   year: 1 },
  // CS Y1
  { code: 'CS101',   title: 'Intro to Computer Science',     credits: 3, dept: 'IT', programs: [0], year: 1 },
  { code: 'CS102',   title: 'Programming Fundamentals',      credits: 3, dept: 'IT', programs: [0], year: 1 },
  // CS Y2
  { code: 'CS210',   title: 'Data Structures & Algorithms',  credits: 4, dept: 'IT', programs: [0], year: 2 },
  { code: 'CS220',   title: 'Operating Systems',             credits: 3, dept: 'IT', programs: [0], year: 2 },
  { code: 'CS230',   title: 'Database Systems',              credits: 3, dept: 'IT', programs: [0], year: 2 },
  // CS Y3
  { code: 'CS340',   title: 'Software Engineering',          credits: 4, dept: 'IT', programs: [0], year: 3 },
  { code: 'CS350',   title: 'Computer Networks',             credits: 3, dept: 'IT', programs: [0], year: 3 },
  // IT Y1
  { code: 'IT101',   title: 'IT Fundamentals',               credits: 3, dept: 'IT', programs: [1], year: 1 },
  { code: 'IT102',   title: 'Web Technologies',              credits: 3, dept: 'IT', programs: [1], year: 1 },
  // IT Y2
  { code: 'IT201',   title: 'Database Administration',       credits: 3, dept: 'IT', programs: [1], year: 2 },
  { code: 'IT210',   title: 'Network Administration',        credits: 3, dept: 'IT', programs: [1], year: 2 },
  // IT Y3
  { code: 'IT301',   title: 'Information Security',          credits: 4, dept: 'IT', programs: [1], year: 3 },
  { code: 'IT310',   title: 'Cloud Computing',               credits: 3, dept: 'IT', programs: [1], year: 3 },
  // BUS Y1
  { code: 'BUS101',  title: 'Principles of Management',      credits: 3, dept: 'Business', programs: [2], year: 1 },
  { code: 'BUS102',  title: 'Microeconomics',                credits: 3, dept: 'Business', programs: [2], year: 1 },
  // BUS Y2
  { code: 'BUS201',  title: 'Financial Accounting',          credits: 3, dept: 'Business', programs: [2], year: 2 },
  { code: 'BUS210',  title: 'Marketing Management',          credits: 3, dept: 'Business', programs: [2], year: 2 },
  // BUS Y3
  { code: 'BUS301',  title: 'Business Statistics',           credits: 3, dept: 'Business', programs: [2], year: 3 },
  { code: 'BUS310',  title: 'Strategic Management',          credits: 3, dept: 'Business', programs: [2], year: 3 },
  // ENG Y1
  { code: 'ENG201',  title: 'Engineering Mathematics',       credits: 4, dept: 'Engineering', programs: [3], year: 1 },
  { code: 'ENG202',  title: 'Engineering Physics',           credits: 3, dept: 'Engineering', programs: [3], year: 1 },
  // ENG Y2
  { code: 'ENG301',  title: 'Mechanics of Materials',        credits: 3, dept: 'Engineering', programs: [3], year: 2 },
  { code: 'ENG310',  title: 'Thermodynamics',                credits: 3, dept: 'Engineering', programs: [3], year: 2 },
  // ENG Y3
  { code: 'ENG401',  title: 'Control Systems',               credits: 4, dept: 'Engineering', programs: [3], year: 3 },
  { code: 'ENG410',  title: 'Engineering Design Project',    credits: 4, dept: 'Engineering', programs: [3], year: 3 },
];

// Semesters we will create (4 semesters)
const SEMESTER_DEFS = [
  { code: 'FALL-2024',   name: 'Fall 2024',   ayName: '2024/2025', ayStart: '2024-09-01', ayEnd: '2025-08-31', start: '2024-09-01', end: '2025-01-15' },
  { code: 'SPRING-2025', name: 'Spring 2025', ayName: '2024/2025', ayStart: '2024-09-01', ayEnd: '2025-08-31', start: '2025-01-20', end: '2025-06-30' },
  { code: 'FALL-2025',   name: 'Fall 2025',   ayName: '2025/2026', ayStart: '2025-09-01', ayEnd: '2026-08-31', start: '2025-09-01', end: '2026-01-15' },
  { code: 'SPRING-2026', name: 'Spring 2026', ayName: '2025/2026', ayStart: '2025-09-01', ayEnd: '2026-08-31', start: '2026-01-15', end: '2026-06-30' },
];

// Grade scale
function gradeFromScore(score: number): { grade: string; points: number } {
  if (score >= 85) return { grade: 'A', points: 4.0 };
  if (score >= 80) return { grade: 'A-', points: 3.7 };
  if (score >= 75) return { grade: 'B+', points: 3.3 };
  if (score >= 70) return { grade: 'B', points: 3.0 };
  if (score >= 65) return { grade: 'B-', points: 2.7 };
  if (score >= 60) return { grade: 'C+', points: 2.3 };
  if (score >= 55) return { grade: 'C', points: 2.0 };
  if (score >= 50) return { grade: 'C-', points: 1.7 };
  if (score >= 45) return { grade: 'D', points: 1.0 };
  return { grade: 'F', points: 0.0 };
}

// Deterministic "random" score for variety
function pseudoScore(studentIdx: number, courseIdx: number, salt: number): number {
  return 48 + ((studentIdx * 17 + courseIdx * 31 + salt * 13) % 50);
}

async function main() {
  console.log('Seeding 20 Somali students with FULL academic records...\n');
  const passwordHash = await bcrypt.hash(PASSWORD, 12);

  // ═══════════════════ Infrastructure
  const campus = await prisma.campus.upsert({
    where: { id: 'campus-main' },
    update: {},
    create: { id: 'campus-main', name: 'Main Campus', shortName: 'MAIN', address: '1 University Way', active: true },
  });

  const faculty = await prisma.faculty.upsert({
    where: { code: 'FST' },
    update: {},
    create: { code: 'FST', name: 'Faculty of Science & Technology' },
  });

  const deptMap: Record<string, string> = {};
  for (const d of DEPARTMENTS) {
    const dept = await prisma.department.upsert({
      where: { code: d.code },
      update: {},
      create: { code: d.code, name: d.name, facultyId: faculty.id },
    });
    deptMap[d.code] = dept.id;
  }

  const programIds: string[] = [];
  for (const p of PROGRAMS) {
    const deptId = Object.values(deptMap)[p.deptIdx] ?? Object.values(deptMap)[0];
    const prog = await prisma.program.upsert({
      where: { code: p.code },
      update: {},
      create: { code: p.code, name: p.name, departmentId: deptId, level: ProgramLevel.BACHELORS, durationYears: 4, creditRequirement: 120 },
    });
    programIds.push(prog.id);
  }

  // ═══════════════════ Academic Years + Semesters
  const semesterIds: Record<string, string> = {};
  for (const s of SEMESTER_DEFS) {
    const ay = await prisma.academicYear.upsert({
      where: { name: s.ayName },
      update: {},
      create: { name: s.ayName, startDate: new Date(s.ayStart), endDate: new Date(s.ayEnd), isCurrent: s.ayName === '2025/2026', status: s.ayName === '2025/2026' ? 'ACTIVE' : 'PLANNED' },
    });
    const sem = await prisma.semester.upsert({
      where: { code: s.code },
      update: {},
      create: {
        name: s.name, code: s.code, academicYearId: ay.id,
        number: SEMESTER_DEFS.filter((x) => x.ayName === s.ayName).findIndex((x) => x.code === s.code) + 1,
        startDate: new Date(s.start), endDate: new Date(s.end),
        registrationDeadline: new Date(s.start),
        isActive: s.code === 'SPRING-2026',
      },
    });
    semesterIds[s.code] = sem.id;
  }
  console.log('  Infrastructure: campus, faculty, departments, programs, semesters');

  // ═══════════════════ Courses
  const courseMap: Record<string, string> = {};
  for (const c of COURSES) {
    const row = await prisma.course.upsert({
      where: { code: c.code },
      update: { title: c.title, credits: c.credits },
      create: { code: c.code, title: c.title, credits: c.credits, department: c.dept, semester: 'Spring 2026', active: true },
    });
    courseMap[c.code] = row.id;
    // Link to programs
    for (const pi of c.programs) {
      await prisma.programCourse.upsert({
        where: { programId_courseId: { programId: programIds[pi], courseId: row.id } },
        update: {},
        create: { programId: programIds[pi], courseId: row.id, required: true, year: c.year },
      });
    }
  }
  console.log(`  Courses: ${COURSES.length}`);

  // ═══════════════════ Fee structures
  const feeAmounts: Record<number, number> = { 0: 2500, 1: 2200, 2: 1800, 3: 2800 };
  for (let i = 0; i < PROGRAMS.length; i++) {
    await prisma.feeStructure.upsert({
      where: { code: `TUITION-${PROGRAMS[i].code}` },
      update: { amount: feeAmounts[i], programId: programIds[i], active: true },
      create: {
        code: `TUITION-${PROGRAMS[i].code}`,
        name: `Tuition Fee — ${PROGRAMS[i].name}`,
        type: FeeType.TUITION,
        amount: feeAmounts[i],
        applyTo: FeeApplyTo.PROGRAM,
        programId: programIds[i],
        active: true,
      },
    });
  }

  // ═══════════════════ Student role
  const studentRole = await prisma.role.findUnique({ where: { key: 'STUDENT' } });
  if (!studentRole) throw new Error('STUDENT role not found — run main seed first');

  // ═══════════════════ Create 20 students
  console.log('\n  Creating 20 students with full records...');
  const profileIds: string[] = [];

  for (let i = 0; i < STUDENTS.length; i++) {
    const s = STUDENTS[i];
    const idx = (i + 100).toString().padStart(4, '0');
    const studentId = `STU-2026-${idx}`;
    const email = `${s.firstName.toLowerCase()}.${s.lastName.toLowerCase()}@student.pust.edu`;

    const user = await prisma.user.upsert({
      where: { email },
      update: { firstName: s.firstName, lastName: s.lastName, status: 'ACTIVE', emailVerified: true, campusId: campus.id },
      create: {
        email, passwordHash,
        firstName: s.firstName, lastName: s.lastName,
        status: 'ACTIVE', emailVerified: true, campusId: campus.id,
        roles: { connect: [{ id: studentRole.id }] },
      },
    });

    // Use userId as the unique key — each user should have exactly one profile
    let profile = await prisma.studentProfile.findUnique({ where: { userId: user.id } });
    if (profile) {
      profile = await prisma.studentProfile.update({
        where: { userId: user.id },
        data: {
          studentId, programId: programIds[s.programIdx],
          yearOfStudy: s.yearOfStudy, gender: s.gender,
          dateOfBirth: new Date(s.dob), campusId: campus.id,
          program: PROGRAMS[s.programIdx].name,
          department: DEPARTMENTS[PROGRAMS[s.programIdx].deptIdx]?.name ?? 'IT',
        },
      });
    } else {
      profile = await prisma.studentProfile.create({
        data: {
          studentId, userId: user.id, campusId: campus.id,
          programId: programIds[s.programIdx],
          program: PROGRAMS[s.programIdx].name,
          department: DEPARTMENTS[PROGRAMS[s.programIdx].deptIdx]?.name ?? 'IT',
          yearOfStudy: s.yearOfStudy, gender: s.gender,
          status: StudentStatus.ACTIVE,
          enrollmentDate: new Date(`${2026 - s.yearOfStudy}-09-01`),
          dateOfBirth: new Date(s.dob),
          intakeYear: (2026 - s.yearOfStudy).toString(),
        },
      });
    }
    profileIds.push(profile.id);

    // ────── Determine which semesters this student has been through
    const semestersForStudent = SEMESTER_DEFS.filter((sem) => {
      const semYear = parseInt(sem.ayName.split('/')[0]);
      const enrollYear = 2026 - s.yearOfStudy;
      return semYear >= enrollYear;
    });

    // Courses for this student by year
    const programCourses = COURSES.filter((c) => c.programs.includes(s.programIdx));

    // Map semesters to course-years: Fall=odd semester, Spring=even
    // Year 1: Fall sem1 + Spring sem2; Year 2: Fall sem3 + Spring sem4
    let semIdx = 0;
    for (const semDef of semestersForStudent) {
      const semId = semesterIds[semDef.code];
      const isFall = semDef.code.startsWith('FALL');
      const academicYear = Math.floor(semIdx / 2) + 1; // year 1, 2, 3...
      semIdx++;

      // Get courses for this academic year
      const semCourses = programCourses.filter((c) => c.year === academicYear);
      // Split: first half for fall, second half for spring
      const half = Math.ceil(semCourses.length / 2);
      const coursesThisSem = isFall ? semCourses.slice(0, half) : semCourses.slice(half);
      // Also add shared courses in year 1 fall
      const sharedY1 = programCourses.filter((c) => c.year === 1 && c.programs.length > 2);
      const extraCourses = (academicYear === 1 && isFall) ? sharedY1 : [];
      const allCourses = [...new Set([...coursesThisSem, ...extraCourses])];

      if (allCourses.length === 0) continue;

      const isCurrentSemester = semDef.code === 'SPRING-2026';
      const isPast = !isCurrentSemester;

      // Semester enrollment
      const semEnrollKey = { studentProfileId: profile.id, semesterId: semId };
      await prisma.semesterEnrollment.upsert({
        where: { studentProfileId_semesterId: semEnrollKey },
        update: { status: isPast ? 'COMPLETED' : 'ENROLLED' },
        create: { ...semEnrollKey, status: isPast ? 'COMPLETED' : 'ENROLLED', enrolledAt: new Date(semDef.start) },
      });

      for (let ci = 0; ci < allCourses.length; ci++) {
        const c = allCourses[ci];
        const courseId = courseMap[c.code];

        // Course enrollment
        await prisma.studentEnrollment.upsert({
          where: { studentProfileId_courseId: { studentProfileId: profile.id, courseId } },
          update: { semesterId: semId, semester: semDef.name, status: isPast ? RegistrationStatus.COMPLETED : RegistrationStatus.REGISTERED },
          create: {
            studentProfileId: profile.id, courseId,
            semester: semDef.name, semesterId: semId,
            status: isPast ? RegistrationStatus.COMPLETED : RegistrationStatus.REGISTERED,
          },
        });

        // ────── Attendance (8 sessions per course)
        const attendanceDates: Date[] = [];
        const baseDate = new Date(semDef.start);
        for (let d = 0; d < 8; d++) {
          const date = new Date(baseDate);
          date.setDate(date.getDate() + 7 + d * 4); // every ~4 days
          date.setHours(8, 0, 0, 0);
          attendanceDates.push(date);
        }
        const statuses = [AttendanceStatus.PRESENT, AttendanceStatus.PRESENT, AttendanceStatus.PRESENT, AttendanceStatus.LATE, AttendanceStatus.ABSENT, AttendanceStatus.PRESENT, AttendanceStatus.EXCUSED, AttendanceStatus.PRESENT];
        for (let d = 0; d < attendanceDates.length; d++) {
          const sIdx = (i * 3 + d * 7 + ci * 5) % statuses.length;
          await prisma.attendanceRecord.upsert({
            where: { studentProfileId_courseId_date: { studentProfileId: profile.id, courseId, date: attendanceDates[d] } },
            update: { status: statuses[sIdx] },
            create: { studentProfileId: profile.id, courseId, date: attendanceDates[d], status: statuses[sIdx] },
          });
        }

        // ────── Assignments (2 per course-semester) with submissions
        for (let ai = 0; ai < 2; ai++) {
          const asgId = `demo-asg-${c.code}-${semDef.code}-${ai}`.toLowerCase();
          const dueDate = new Date(semDef.start);
          dueDate.setDate(dueDate.getDate() + 30 + ai * 25);
          const assignment = await prisma.assignment.upsert({
            where: { id: asgId },
            update: { title: `${c.code} Assignment ${ai + 1}`, dueAt: dueDate, maxMarks: 100, courseId: courseId, semesterId: semId },
            create: {
              id: asgId, courseId, semesterId: semId,
              title: `${c.code} Assignment ${ai + 1}`,
              description: `${c.title} — assignment ${ai + 1} for ${semDef.name}`,
              dueAt: dueDate, maxMarks: 100, weightPct: 10,
            },
          });

          // Submission
          const subScore = pseudoScore(i, ci, ai + semIdx * 3);
          const subDate = new Date(dueDate);
          subDate.setDate(subDate.getDate() - 2);
          await prisma.assignmentSubmission.upsert({
            where: { assignmentId_studentProfileId: { assignmentId: asgId, studentProfileId: profile.id } },
            update: { grade: subScore, status: SubmissionStatus.GRADED, feedback: subScore >= 70 ? 'Good work.' : 'Needs improvement.' },
            create: {
              assignmentId: asgId, studentProfileId: profile.id,
              content: 'Submitted electronically.',
              status: SubmissionStatus.GRADED,
              submittedAt: subDate,
              grade: subScore,
              feedback: subScore >= 70 ? 'Good work.' : 'Needs improvement.',
            },
          });
        }

        // ────── Exams (Midterm + Final) with marks
        const examDefs = [
          { suffix: 'mid', title: `${c.code} Midterm`, type: ExamType.MIDTERM, weight: 30, dateOff: 45 },
          { suffix: 'fin', title: `${c.code} Final Exam`, type: ExamType.FINAL, weight: 50, dateOff: 90 },
        ];
        for (const ed of examDefs) {
          const examId = `demo-exam-${c.code}-${semDef.code}-${ed.suffix}`.toLowerCase();
          const examDate = new Date(semDef.start);
          examDate.setDate(examDate.getDate() + ed.dateOff);

          await prisma.exam.upsert({
            where: { id: examId },
            update: { status: isPast ? ExamStatus.COMPLETED : ExamStatus.SCHEDULED, released: isPast },
            create: {
              id: examId, title: ed.title, type: ed.type,
              courseId, semesterId: semId,
              weightPct: ed.weight, maxMarks: 100,
              date: examDate,
              status: isPast ? ExamStatus.COMPLETED : ExamStatus.SCHEDULED,
              released: isPast, releasedAt: isPast ? examDate : undefined,
            },
          });

          // Exam mark
          const markScore = pseudoScore(i, ci, ed.weight + semIdx);
          await prisma.examMark.upsert({
            where: { examId_studentProfileId: { examId, studentProfileId: profile.id } },
            update: { score: markScore },
            create: { examId, studentProfileId: profile.id, score: markScore },
          });
        }

        // ────── Assessment Grade (for past semesters = PUBLISHED, current = DRAFT)
        const caScore = pseudoScore(i, ci, 1);
        const midScore = pseudoScore(i, ci, 30 + semIdx);
        const finalScoreVal = pseudoScore(i, ci, 50 + semIdx);
        const totalScore = Math.round(caScore * 0.2 + midScore * 0.3 + finalScoreVal * 0.5);
        const { grade, points } = gradeFromScore(totalScore);

        await prisma.assessmentGrade.upsert({
          where: { studentProfileId_courseId_semesterId: { studentProfileId: profile.id, courseId, semesterId: semId } },
          update: { total: totalScore, grade, points, status: isPast ? GradeStatus.PUBLISHED : GradeStatus.DRAFT },
          create: {
            studentProfileId: profile.id, courseId, semesterId: semId, semesterName: semDef.name,
            continuousScore: Math.round(caScore * 0.2 * 100 / 100),
            midtermScore: Math.round(midScore * 0.3 * 100 / 100),
            finalScore: Math.round(finalScoreVal * 0.5 * 100 / 100),
            practicalScore: 0,
            total: totalScore, grade, points,
            status: isPast ? GradeStatus.PUBLISHED : GradeStatus.DRAFT,
            approvedBy: isPast ? undefined : undefined,
            approvedAt: isPast ? new Date(semDef.end) : undefined,
            publishedBy: isPast ? undefined : undefined,
            publishedAt: isPast ? new Date(semDef.end) : undefined,
          },
        });

        // ────── Course Result (for past semesters — this powers the transcript)
        if (isPast) {
          await prisma.courseResult.upsert({
            where: { studentProfileId_courseId: { studentProfileId: profile.id, courseId } },
            update: { score: totalScore, grade, points, semester: semDef.name },
            create: {
              studentProfileId: profile.id, courseId,
              semester: semDef.name, score: totalScore, grade, points,
            },
          });
        }
      }

      // ────── Invoice + payment for this semester
      const tuitionAmt = feeAmounts[s.programIdx];
      const invoiceId = `demo-inv-${studentId}-${semDef.code}`.toLowerCase();
      const existingInv = await prisma.invoice.findUnique({ where: { id: invoiceId } });
      if (!existingInv) {
        let paidAmt: number;
        let invStatus: InvoiceStatus;
        if (isPast) {
          // Past semesters: 80% fully paid, 20% partial
          if ((i + semIdx) % 5 !== 0) {
            paidAmt = tuitionAmt; invStatus = InvoiceStatus.PAID;
          } else {
            paidAmt = Math.round(tuitionAmt * 0.6); invStatus = InvoiceStatus.PARTIALLY_PAID;
          }
        } else {
          // Current semester: varied
          if (i % 10 < 3) { paidAmt = tuitionAmt; invStatus = InvoiceStatus.PAID; }
          else if (i % 10 < 7) { paidAmt = Math.round(tuitionAmt * (0.3 + (i * 7 % 40) / 100)); invStatus = InvoiceStatus.PARTIALLY_PAID; }
          else { paidAmt = 0; invStatus = InvoiceStatus.PENDING; }
        }
        const dueDate = new Date(semDef.start);
        dueDate.setDate(dueDate.getDate() + 60);

        await prisma.invoice.create({
          data: {
            id: invoiceId,
            studentProfileId: profile.id,
            semesterId: semId,
            feeType: FeeType.TUITION,
            item: `Tuition — ${semDef.name}`,
            description: `${PROGRAMS[s.programIdx].name} tuition for ${semDef.name}`,
            amount: tuitionAmt, paidAmount: paidAmt, dueDate, status: invStatus,
            payments: paidAmt > 0
              ? { create: [{ amount: paidAmt, method: PaymentMethod.MOBILE_MONEY, ref: `PAY-${studentId}-${semDef.code}`.toUpperCase(), paidAt: new Date(semDef.start) }] }
              : undefined,
          },
        });
      }
    }

    console.log(`    ${(i + 1).toString().padStart(2)}. ${s.firstName} ${s.lastName} (${studentId}) — ${PROGRAMS[s.programIdx].code} Y${s.yearOfStudy} — ${semestersForStudent.length} semesters`);
  }

  // ────── Notifications
  console.log('\n  Creating notifications...');
  for (let i = 0; i < STUDENTS.length; i++) {
    const s = STUDENTS[i];
    const profileId = profileIds[i];
    await prisma.studentNotification.upsert({
      where: { id: `demo-note-welcome-${i}` },
      update: {},
      create: { id: `demo-note-welcome-${i}`, studentProfileId: profileId, type: 'ACADEMIC', title: 'Welcome to Spring 2026', message: `Dear ${s.firstName}, you are enrolled in ${PROGRAMS[s.programIdx].name} for Spring 2026.`, link: '/student' },
    });
    await prisma.studentNotification.upsert({
      where: { id: `demo-note-results-${i}` },
      update: {},
      create: { id: `demo-note-results-${i}`, studentProfileId: profileId, type: 'RESULT', title: 'Previous semester results published', message: 'Your semester grades have been released. Check your transcript.', link: '/student/results' },
    });
    if (i % 3 === 0) {
      await prisma.studentNotification.upsert({
        where: { id: `demo-note-fee-${i}` },
        update: {},
        create: { id: `demo-note-fee-${i}`, studentProfileId: profileId, type: 'FEES', title: 'Fee payment reminder', message: 'Your tuition fees are due. Please make payment before the deadline.', link: '/student/fees' },
      });
    }
  }

  console.log(`
═══════════════════════════════════════════════
  Demo seed complete!

  20 Somali students created with:
    - ${SEMESTER_DEFS.length} semesters of academic history
    - Course enrollments per semester
    - 2 assignments per course per semester (graded)
    - Midterm + Final exams per course (with marks)
    - Assessment grades (published for past semesters)
    - Course results / transcript data
    - 8 attendance records per course per semester
    - Tuition invoices + payments per semester

  Programs:
    BSC-CS  — 5 students
    BSC-IT  — 5 students
    BA-BUS  — 5 students
    BSC-ENG — 5 students

  Password: ${PASSWORD}
  Email: firstname.lastname@student.pust.edu

  Examples:
    abdi.mohamed@student.pust.edu
    amina.hassan@student.pust.edu
    faadumo.ali@student.pust.edu
═══════════════════════════════════════════════
`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
