import { api } from './api';

export type GradeStatus = 'DRAFT' | 'PENDING_APPROVAL' | 'APPROVED' | 'PUBLISHED';

export interface GradeRow {
  id: string;
  studentProfileId: string;
  courseId: string;
  semesterId: string | null;
  semesterName: string | null;
  continuousScore: number;
  midtermScore: number;
  finalScore: number;
  practicalScore: number;
  total: number;
  grade: string | null;
  points: number;
  status: GradeStatus;
  remarks: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  publishedBy: string | null;
  publishedAt: string | null;
  course: { id: string; code: string; title: string; credits: number };
  studentProfile: { studentId: string; user: { firstName: string; lastName: string } };
  semester: { id: string; name: string } | null;
}

export interface SemesterSummary {
  semesterId: string | null;
  name: string;
  courses: GradeRow[];
  creditsEarned: number;
  gpa: number;
}

export interface StudentSnapshot {
  student: { id: string; studentId: string; name: string };
  cgpa: number;
  academicStanding: { key: string; label: string; color: string };
  gradedCourses: number;
  totalCreditsEarned: number;
  semesters: SemesterSummary[];
}

export interface GraduationCheck {
  cgpa: number;
  academicStanding: { key: string; label: string; color: string };
  courseRequirements: { total: number; completed: number; creditCount: number; fromRequirementCredits: number };
  eligible: boolean;
}

export function studentSnapshot(studentProfileId: string) {
  return api<StudentSnapshot>(`/api/v1/exams/students/${studentProfileId}/snapshot`);
}

export function graduationCheck(studentProfileId: string) {
  return api<GraduationCheck>(`/api/v1/exams/students/${studentProfileId}/graduation`);
}
