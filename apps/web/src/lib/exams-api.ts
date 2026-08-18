import { api } from './api';

export type ExamType = 'CONTINUOUS_ASSESSMENT' | 'MIDTERM' | 'FINAL' | 'PRACTICAL' | 'CAT' | 'ATTENDANCE';
export type ExamStatus = 'DRAFT' | 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED';
export type GradeStatus = 'DRAFT' | 'PENDING_APPROVAL' | 'APPROVED' | 'PUBLISHED';

export interface Exam {
  id: string;
  title: string;
  type: ExamType;
  description: string | null;
  weightPct: number | null;
  maxMarks: number;
  date: string | null;
  status: ExamStatus;
  course: { id: string; code: string; title: string } | null;
  semester: { id: string; name: string } | null;
  _count?: { marks?: number };
}

export interface Paginated<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface RosterStudent {
  studentProfileId: string;
  studentId: string;
  name: string;
  enrolledAt: string;
  mark: number | null;
  remarks: string | null;
}

export interface ExamRoster {
  exam: { id: string; title: string; maxMarks: number; status: ExamStatus; course: string };
  roster: RosterStudent[];
}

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

// ---- Exams ----
export function listExams(params?: { courseId?: string; semesterId?: string; type?: ExamType; status?: ExamStatus; search?: string }) {
  const q = params ? new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined) as [string, string][]).toString() : '';
  return api<Paginated<Exam>>(`/api/v1/exams?limit=200${q ? `&${q}` : ''}`);
}

export function getExam(id: string) {
  return api<Exam>(`/api/v1/exams/${id}`);
}

export function createExam(data: Record<string, unknown>) {
  return api(`/api/v1/exams`, { method: 'POST', body: data });
}

export function updateExam(id: string, data: Record<string, unknown>) {
  return api(`/api/v1/exams/${id}`, { method: 'PATCH', body: data });
}

export function deleteExam(id: string) {
  return api(`/api/v1/exams/${id}`, { method: 'DELETE' });
}

export function setExamStatus(id: string, status: ExamStatus) {
  return api(`/api/v1/exams/${id}/status`, { method: 'PATCH', body: { status } });
}

// ---- Roster & marks ----
export function examRoster(id: string) {
  return api<ExamRoster>(`/api/v1/exams/${id}/roster`);
}

export function enterMarks(id: string, marks: { studentProfileId: string; score: number; remarks?: string }[]) {
  return api(`/api/v1/exams/${id}/marks`, { method: 'POST', body: { marks } });
}

// ---- Grades workflow ----
export function listGrades(params: { courseId?: string; semesterId?: string; status?: GradeStatus }) {
  const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined) as [string, string][]).toString();
  return api<GradeRow[]>(`/api/v1/exams/grades${q ? `?${q}` : ''}`);
}

export function computeGrades(data: { courseId?: string; semesterId?: string }) {
  return api(`/api/v1/exams/grades/compute`, { method: 'POST', body: data });
}

export function approveGrades(data: { gradeIds?: string[] }) {
  return api(`/api/v1/exams/grades/approve`, { method: 'POST', body: data });
}

export function submitGrades(data: { gradeIds?: string[] }) {
  return api(`/api/v1/exams/grades/submit`, { method: 'POST', body: data });
}

export function publishGrades(data: { gradeIds?: string[] }) {
  return api(`/api/v1/exams/grades/publish`, { method: 'POST', body: data });
}

// ---- Results / snapshot / graduation ----
export function studentResults(studentProfileId: string) {
  return api<GradeRow[]>(`/api/v1/exams/students/${studentProfileId}/results`);
}

export function studentSnapshot(studentProfileId: string) {
  return api<StudentSnapshot>(`/api/v1/exams/students/${studentProfileId}/snapshot`);
}

export function graduationCheck(studentProfileId: string) {
  return api<GraduationCheck>(`/api/v1/exams/students/${studentProfileId}/graduation`);
}

// ---- Exam templates (standard exam types, admin-managed) ----
export interface ExamTemplate {
  id: string;
  type: ExamType;
  label: string;
  description: string | null;
  maxMarks: number;
  weightPct: number | null;
  active: boolean;
  examsCount: number;
}

export function listExamTemplates() {
  return api<{ data: ExamTemplate[] }>(`/api/v1/exams/templates`);
}

export function createExamTemplate(data: {
  type: ExamType;
  label: string;
  description?: string;
  maxMarks: number;
  weightPct?: number;
  active?: boolean;
}) {
  return api(`/api/v1/exams/templates`, { method: 'POST', body: data });
}

export function updateExamTemplate(id: string, data: Partial<{ label: string; description: string; maxMarks: number; weightPct: number; active: boolean }>) {
  return api(`/api/v1/exams/templates/${id}`, { method: 'PATCH', body: data });
}

export function deleteExamTemplate(id: string) {
  return api(`/api/v1/exams/templates/${id}`, { method: 'DELETE' });
}

// ---- Final exam review ----
export interface FacultyLite { id: string; code: string; name: string; }
export interface ProgramLite { id: string; code: string; name: string; }
export interface CourseLite { id: string; code: string; title: string; credits: number; }
export interface ReviewExamRow {
  exam: { id: string; title: string; type: ExamType; maxMarks: number; weightPct: number | null; date: string | null; status: ExamStatus; released: boolean; releasedAt: string | null };
  roster: { studentProfileId: string; studentId: string; name: string; score: number | null; remarks: string | null }[];
}
export interface ReviewCourseResponse {
  course: CourseLite;
  exams: ReviewExamRow[];
}

export function finalReviewFaculties() {
  return api<FacultyLite[]>(`/api/v1/exams/final-review/faculties`);
}
export function finalReviewPrograms(facultyId: string) {
  return api<ProgramLite[]>(`/api/v1/exams/final-review/programs?facultyId=${facultyId}`);
}
export function finalReviewCourses(programId: string) {
  return api<CourseLite[]>(`/api/v1/exams/final-review/courses?programId=${programId}`);
}
export function finalReviewCourse(courseId: string, programId?: string) {
  return api<ReviewCourseResponse>(`/api/v1/exams/final-review/course/${courseId}${programId ? `?programId=${programId}` : ''}`);
}
export function releaseFinalExam(examId: string) {
  return api(`/api/v1/exams/final-review/${examId}/release`, { method: 'POST' });
}