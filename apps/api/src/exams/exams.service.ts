import { Injectable, NotFoundException } from '@nestjs/common';
import { GradeStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { studentCurriculum } from '../academics/curriculum.util';
import { bestAttempts, earnedCredits, gpa, publishedResults } from '../academics/results.util';

@Injectable()
export class ExamsService {
  constructor(private readonly prisma: PrismaService) {}

  async computeAssessmentSnapshot(studentProfileId: string) {
    const profile = await this.prisma.studentProfile.findUnique({
      where: { id: studentProfileId },
      include: { user: { select: { firstName: true, lastName: true } } },
    });
    if (!profile) throw new NotFoundException('Student profile not found');

    const rows = await this.prisma.assessmentGrade.findMany({
      where: { studentProfileId, status: GradeStatus.PUBLISHED },
      include: { course: { select: { id: true, code: true, title: true, credits: true } }, semester: { select: { id: true, name: true } } },
      orderBy: { semesterName: 'asc' },
    });

    const bySemester = new Map<string, { semesterId: string | null; name: string; rows: typeof rows }>();
    for (const r of rows) {
      const key = r.semesterId ?? 'unspecified';
      const bucket = bySemester.get(key) ?? { semesterId: r.semesterId, name: r.semesterName ?? 'Semester', rows: [] as typeof rows };
      bucket.rows.push(r);
      bySemester.set(key, bucket);
    }

    const semesters = [...bySemester.values()]
      .map((s) => {
        const credits = s.rows.reduce((a, r) => a + r.course.credits, 0);
        const points = s.rows.reduce((a, r) => a + r.points * r.course.credits, 0);
        return {
          semesterId: s.semesterId,
          name: s.name,
          courses: s.rows,
          creditsEarned: credits,
          gpa: credits > 0 ? Math.round((points / credits) * 100) / 100 : 0,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));

    // The same figures as the transcript: each course counts once, at its best attempt.
    const results = await publishedResults(this.prisma, [studentProfileId]);
    const totalCredits = earnedCredits(results);
    const cgpa = gpa(bestAttempts(results)) ?? 0;

    const standing = this.academicStanding(cgpa);

    return {
      student: { id: profile.id, studentId: profile.studentId, name: `${profile.user.firstName} ${profile.user.lastName}` },
      cgpa,
      academicStanding: standing,
      gradedCourses: rows.length,
      totalCreditsEarned: totalCredits,
      semesters,
    };
  }

  async graduationEligibility(studentProfileId: string) {
    const snapshot = await this.computeAssessmentSnapshot(studentProfileId);
    const program = await this.prisma.studentProfile.findUnique({
      where: { id: studentProfileId },
      select: { programId: true },
    });

    let requirementTotal = 0;
    let tookCredit = 0;
    let requiredTaken = 0;
    if (program?.programId) {
      const pc = await studentCurriculum(this.prisma, studentProfileId);
      const courseIds = pc.map((c) => c.courseId);
      const taken = await this.prisma.assessmentGrade.count({ where: { studentProfileId, courseId: { in: courseIds }, status: GradeStatus.PUBLISHED } });
      requirementTotal = pc.length;
      requiredTaken = taken;
      const creditsSum = await this.prisma.course.aggregate({ where: { id: { in: courseIds } }, _sum: { credits: true } });
      const takenCourseRows = await this.prisma.course.findMany({ where: { id: { in: courseIds }, grades: { some: { studentProfileId, status: GradeStatus.PUBLISHED } } } });
      tookCredit = takenCourseRows.reduce((a, c) => a + c.credits, 0);
    }

    return {
      ...snapshot,
      programme: program?.programId ?? null,
      courseRequirements: {
        total: requirementTotal,
        completed: requiredTaken,
        creditCount: tookCredit,
        fromRequirementCredits: requirementTotal > 0 ? Math.round((requiredTaken / requirementTotal) * 100) : 0,
      },
      eligible: this.isEligible(snapshot.cgpa, requirementTotal, requiredTaken),
    };
  }

  private isEligible(cgpa: number, requirementTotal: number, requiredTaken: number) {
    const minCreditLoad = 30;
    const creditTaken = requiredTaken * 3;
    return cgpa >= 2.0 && creditTaken >= minCreditLoad && requiredTaken >= Math.min(requirementTotal || Infinity, 8);
  }

  private academicStanding(cgpa: number) {
    if (cgpa >= 3.5) return { key: 'GOOD', label: 'Good Standing', color: 'green' };
    if (cgpa >= 2.0) return { key: 'SATISFACTORY', label: 'Satisfactory', color: 'blue' };
    if (cgpa >= 1.5) return { key: 'PROBATION', label: 'Academic Probation', color: 'amber' };
    return { key: 'WARNING', label: 'Academic Warning', color: 'red' };
  }
}
