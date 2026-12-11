import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { StudentStandingService } from '../students/student-standing.service';
import { bestAttempts, earnedCredits, gpa, publishedResults } from '../academics/results.util';

import { transcriptPdf } from '../academics/transcript';

@Injectable()
export class AcademicHistoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly standing: StudentStandingService,
  ) {}

  transcript(studentProfileId: string) {
    return transcriptPdf(this.prisma, studentProfileId);
  }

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

    const results = await publishedResults(this.prisma, [studentProfileId]);

    const enrollments = await this.prisma.studentEnrollment.findMany({
      where: { studentProfileId },
      include: { course: true, semesterRef: true },
      orderBy: { enrolledAt: 'desc' },
    });

    const mapped = results.map(({ course, ...r }) => ({
      ...r,
      course: { code: course.code, title: course.title, credits: course.credits },
    }));

    const totalCredits = earnedCredits(results);
    const average = (gpa(bestAttempts(results)) ?? 0).toFixed(2);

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
      transcript: { gpa: average, totalCredits, results: mapped },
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