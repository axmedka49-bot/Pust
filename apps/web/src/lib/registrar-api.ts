import { api } from './api';

export interface Paginated<T> {
  data: T[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

// ---- Admissions ----
export interface CampusRef {
  id: string;
  name: string;
  shortName: string | null;
}

export interface AdmissionGuardian {
  name: string;
  relationship?: string;
  phone?: string;
  email?: string;
  occupation?: string;
  primaryContact?: boolean;
}

export interface AdmissionDocument {
  name: string;
  category?: string;
  url?: string;
  mimeType?: string;
  size?: number;
}

export interface AdmissionApplication {
  id: string;
  reference: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  dateOfBirth: string | null;
  gender: string;
  nationalId: string | null;
  address: string | null;
  source: string;
  previousSchool: string | null;
  previousResult: string | null;
  intakeYear: string | null;
  year: number;
  programId: string | null;
  programText: string | null;
  department: string | null;
  campusId: string | null;
  status: string;
  notes: string | null;
  decidedBy: string | null;
  decidedAt: string | null;
  studentProfileId: string | null;
  campus: CampusRef | null;
  program: { id: string; name: string; code: string } | null;
  guardians: AdmissionGuardian[];
  documents: AdmissionDocument[];
  studentProfile: { id: string; studentId: string; user: { firstName: string; lastName: string }; guardians: AdmissionGuardian[]; documents: AdmissionDocument[] } | null;
}

export function listApplications(params: { page?: number; limit?: number; search?: string; status?: string }) {
  const q = new URLSearchParams();
  if (params.page) q.set('page', String(params.page));
  if (params.limit) q.set('limit', String(params.limit));
  if (params.search) q.set('search', params.search);
  if (params.status) q.set('status', params.status);
  return api<Paginated<AdmissionApplication>>(`/api/v1/registrar/admissions?${q.toString()}`);
}

export function getApplication(id: string) {
  return api<AdmissionApplication>(`/api/v1/registrar/admissions/${id}`);
}

export interface UpdateApplicationInput {
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  dateOfBirth?: string;
  gender?: string;
  nationalId?: string;
  address?: string;
  source?: string;
  previousSchool?: string;
  previousResult?: string;
  intakeYear?: string;
  year?: number;
  programId?: string;
  programText?: string;
  department?: string;
  campusId?: string;
  notes?: string;
}

export function updateApplication(id: string, data: UpdateApplicationInput) {
  return api<AdmissionApplication>(`/api/v1/registrar/admissions/${id}`, { method: 'PATCH', body: data });
}

export function reviewApplication(id: string) {
  return api(`/api/v1/registrar/admissions/${id}/review`, { method: 'POST' });
}

export function approveApplication(id: string) {
  return api<{ student: { id: string; studentId: string }; credentials: { email: string; tempPassword: string } }>(
    `/api/v1/registrar/admissions/${id}/approve`,
    { method: 'POST', body: {} },
  );
}

export function rejectApplication(id: string, reason?: string) {
  return api(`/api/v1/registrar/admissions/${id}/reject`, { method: 'POST', body: { reason } });
}

export function withdrawApplication(id: string) {
  return api(`/api/v1/registrar/admissions/${id}/withdraw`, { method: 'POST' });
}

// ---- Referenced data ----
export function listCampuses() {
  return api<CampusRef[]>('/api/v1/registrar/students/campuses');
}

// ---- Enrollment ----
export interface EnrollmentRow {
  id: string;
  status: string;
  enrolledAt: string;
  course: { id: string; code: string; title: string; credits: number };
  semesterRef: { id: string; name: string } | null;
  studentProfile: { id: string; studentId: string; user: { firstName: string; lastName: string } };
}

export function listEnrollments(params: { page?: number; limit?: number; search?: string; status?: string; semesterId?: string; facultyId?: string; departmentId?: string; courseId?: string }) {
  const q = new URLSearchParams();
  if (params.page) q.set('page', String(params.page));
  if (params.limit) q.set('limit', String(params.limit));
  if (params.search) q.set('search', params.search);
  if (params.status) q.set('status', params.status);
  if (params.semesterId) q.set('semesterId', params.semesterId);
  if (params.facultyId) q.set('facultyId', params.facultyId);
  if (params.departmentId) q.set('departmentId', params.departmentId);
  if (params.courseId) q.set('courseId', params.courseId);
  return api<Paginated<EnrollmentRow>>(`/api/v1/registrar/enrollments?${q.toString()}`);
}

export function enrollStudent(data: { studentProfileId: string; courseId: string; semesterId?: string }) {
  return api(`/api/v1/registrar/enrollments`, { method: 'POST', body: data });
}

export function dropEnrollment(id: string) {
  return api(`/api/v1/registrar/enrollments/${id}/drop`, { method: 'POST' });
}

// ---- Academic history ----
export interface AcademicHistory {
  student: {
    id: string;
    studentId: string;
    name: string;
    email: string;
    program: string | null;
    academicProgram: { id: string; name: string; code: string } | null;
    yearOfStudy: number | null;
    currentGpa: number | null;
    status: string;
    campus: { id: string; name: string } | null;
    enrollmentDate: string | null;
  };
  graduation: { degree: string | null; classification: string | null; awardDate: string | null } | null;
  alumni: unknown;
  transcript: { gpa: string; totalCredits: number; results: { semester: string | null; score: number; grade: string | null; points: number; credits: number; course: { code: string; title: string } }[] };
  enrollments: { id: string; status: string; semesterName: string | null; course: { code: string; title: string; credits: number } }[];
}

export function academicHistory(studentProfileId: string) {
  return api<AcademicHistory>(`/api/v1/registrar/students/${studentProfileId}/history`);
}

// ---- Graduation ----
export interface GraduationAuditRow {
  id: string;
  studentId: string;
  name: string;
  program: string | null;
  currentRegistrations: number;
  eligible: boolean;
  requirements: {
    totalRequiredCourses: number;
    completedRequiredCourses: number;
    missingCourses: string[];
    earnedCredits: number;
    requiredCredits: number;
    earnedCreditsMet: boolean;
  };
}

export function graduationCandidates(programId?: string) {
  return api<{ data: GraduationAuditRow[]; meta: { total: number; eligible: number; ineligible: number } }>(
    `/api/v1/registrar/graduation/candidates${programId ? `?programId=${programId}` : ''}`,
  );
}

export function listGraduated() {
  return api<{ data: { id: string; degree: string | null; classification: string | null; awardDate: string | null; ceremonyDate: string | null; studentProfile: { id: string; studentId: string; user: { firstName: string; lastName: string } } }[] }>(
    `/api/v1/registrar/graduation/graduated`,
  );
}

export function graduateStudent(studentProfileId: string, data: Record<string, unknown> = {}) {
  return api(`/api/v1/registrar/graduation/students/${studentProfileId}/graduate`, { method: 'POST', body: data });
}

// ---- Student registration ----
export interface RegisterGuardianInput {
  name: string;
  relationship: string;
  phone?: string;
  email?: string;
  occupation?: string;
  primaryContact?: boolean;
}

export interface RegisterDocumentInput {
  category?: string;
  name: string;
  url?: string;
  mimeType?: string;
  size?: number;
}

export interface RegisterStudentInput {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  nationalId?: string;
  dateOfBirth?: string;
  gender?: string;
  address?: string;
  campusId?: string;
  programId?: string;
  program?: string;
  department?: string;
  yearOfStudy?: number;
  intakeYear?: string;
  previousSchool?: string;
  previousResult?: string;
  guardians?: RegisterGuardianInput[];
  documents?: RegisterDocumentInput[];
}

export function registerStudent(data: RegisterStudentInput) {
  return api<{
    application: { id: string; reference: string; email: string; name: string; status: string };
  }>('/api/v1/registrar/students/register', { method: 'POST', body: data });
}

export async function uploadStudentDocuments(files: File[]) {
  const body = new FormData();
  files.forEach((f) => body.append('files', f));
  return api<{ url: string; fileName: string; mimeType: string; size: number }[]>('/api/v1/students/documents/upload', {
    method: 'POST',
    body,
  });
}