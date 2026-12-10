import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface StandingInfo {
  year: number;
  label: string;
  creditsEarned: number;
}

const DEFAULT_THRESHOLDS = [0, 30, 60, 90];
const DEFAULT_LABELS: Record<number, string> = {
  1: 'Freshman',
  2: 'Sophomore',
  3: 'Junior',
  4: 'Senior',
};

function thresholdsForProgram(creditRequirement?: number | null): number[] {
  if (!creditRequirement || creditRequirement <= 0) return DEFAULT_THRESHOLDS;
  const quarter = Math.ceil(creditRequirement / 4);
  return [0, quarter, quarter * 2, quarter * 3];
}
import { earnedCredits, publishedResults } from '../academics/results.util';

@Injectable()
export class StudentStandingService {
  constructor(private readonly prisma: PrismaService) {}

  standingFromCredits(
    creditsEarned: number,
    creditRequirement?: number | null,
  ): StandingInfo {
    const thresholds = thresholdsForProgram(creditRequirement);
    let year = 1;
    for (let i = 1; i < thresholds.length; i++) {
      if (creditsEarned >= thresholds[i]) year = i + 1;
      else break;
    }
    return {
      year,
      label: DEFAULT_LABELS[year] ?? `Year ${year}`,
      creditsEarned,
    };
  }

  async creditsEarned(studentProfileId: string): Promise<number> {
    return earnedCredits(await publishedResults(this.prisma, [studentProfileId]));
  }

  async standing(studentProfileId: string): Promise<StandingInfo> {
    const profile = await this.prisma.studentProfile.findUnique({
      where: { id: studentProfileId },
      select: { academicProgram: { select: { creditRequirement: true } } },
    });
    const credits = await this.creditsEarned(studentProfileId);
    return this.standingFromCredits(credits, profile?.academicProgram?.creditRequirement);
  }

  async currentSemester(studentProfileId: string) {
    const map = await this.currentSemesterMap([studentProfileId]);
    return map.get(studentProfileId) ?? null;
  }

  async currentSemesterMap(studentProfileIds: string[]) {
    type CurrentSemester = {
      id: string;
      name: string;
      code: string;
      academicYear: { id: string; name: string };
    };
    const map = new Map<string, CurrentSemester | null>();
    if (studentProfileIds.length === 0) return map;

    const enrollments = await this.prisma.semesterEnrollment.findMany({
      where: { studentProfileId: { in: studentProfileIds }, status: 'ENROLLED' },
      include: { semester: { include: { academicYear: true } } },
      orderBy: [{ semester: { startDate: 'desc' } }, { enrolledAt: 'desc' }],
    });

    for (const id of studentProfileIds) {
      const match =
        enrollments.find((e) => e.studentProfileId === id && e.semester.isActive) ??
        enrollments.find((e) => e.studentProfileId === id);
      map.set(
        id,
        match
          ? {
              id: match.semester.id,
              name: match.semester.name,
              code: match.semester.code,
              academicYear: { id: match.semester.academicYear.id, name: match.semester.academicYear.name },
            }
          : null,
      );
    }
    return map;
  }

  async standingMap(studentProfileIds: string[]): Promise<Map<string, StandingInfo>> {
    if (studentProfileIds.length === 0) return new Map();

    const profiles = await this.prisma.studentProfile.findMany({
      where: { id: { in: studentProfileIds } },
      select: {
        id: true,
        academicProgram: { select: { creditRequirement: true } },
      },
    });
    const creditRequirements = new Map<string, number | null>();
    for (const p of profiles) {
      creditRequirements.set(p.id, p.academicProgram?.creditRequirement ?? null);
    }

    const results = await publishedResults(this.prisma, studentProfileIds);

    const map = new Map<string, StandingInfo>();
    for (const id of studentProfileIds) {
      const credits = earnedCredits(results.filter((r) => r.studentProfileId === id));
      map.set(id, this.standingFromCredits(credits, creditRequirements.get(id) ?? null));
    }
    return map;
  }
}
