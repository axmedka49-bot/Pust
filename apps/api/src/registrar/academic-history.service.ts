import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { StudentStandingService } from '../students/student-standing.service';

@Injectable()
export class AcademicHistoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly standing: StudentStandingService,
  ) {}

  /** Registrar-facing academic record for any student (profile, transcript, enrolment). */
  async history(studentProfileId: string) {
    const profile = await this.prisma.studentProfile.findUnique({
      where: { id: studentProfileId },
      include: {
        user: true,
        campus: true,
        academicProgram: true,
        graduation: true,
        alumni: true,
      },
    });
    if (!profile) throw new NotFoundException('Student profile not found');

    const results = await this.prisma.courseResult.findMany({
      where: { studentProfileId },
      include: { course: true },
      orderBy: { course: { code: 'asc' } },
    });

    const enrollments = await this.prisma.studentEnrollment.findMany({
      where: { studentProfileId },
      include: { course: true, semesterRef: true },
      orderBy: { enrolledAt: 'desc' },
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

    const standing = await this.standing.standing(studentProfileId);

    return {
      student: {
        id: profile.id,
        studentId: profile.studentId,
        name: `${profile.user.firstName} ${profile.user.lastName}`,
        email: profile.user.email,
        program: profile.program,
        academicProgram: profile.academicProgram,
        yearOfStudy: standing.year,
        standing,
        currentGpa: profile.currentGpa,
        status: profile.status,
        campus: profile.campus,
        enrollmentDate: profile.enrollmentDate,
      },
      graduation: profile.graduation,
      alumni: profile.alumni,
      transcript: { gpa, totalCredits, results: mapped },
      enrollments: enrollments.map((e) => ({
        id: e.id,
        status: e.status,
        enrolledAt: e.enrolledAt,
        semester: e.semester,
        semesterName: e.semesterRef?.name ?? null,
        course: { code: e.course.code, title: e.course.title, credits: e.course.credits },
      })),
    };
  }
}