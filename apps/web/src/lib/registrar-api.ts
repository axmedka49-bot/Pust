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
  batchId: string | null;
  batch?: { id: string; name: string; code: string } | null;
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

export function approveApplication(id: string, batchId?: string) {
  return api<{
    student: { id: string; studentId: string };
    credentials: { email: string; tempPassword: string };
    batch?: { placed: boolean; message?: string };
  }>(`/api/v1/registrar/admissions/${id}/approve`, { method: 'POST', body: batchId ? { batchId } : {} });
}

export function rejectApplication(id: string, reason?: string) {
  return api(`/api/v1/registrar/admissions/${id}/reject`, { method: 'POST', body: { reason } });
}

// ---- Referenced data ----
export function listCampuses() {
  return api<CampusRef[]>('/api/v1/registrar/students/campuses');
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
import type { ClearanceStatus } from './finance-api';
export interface GraduationAuditRow {
  id: string;
  studentId: string;
  name: string;
  program: string | null;
  currentRegistrations: number;
  eligible: boolean;
  financialClearance?: ClearanceStatus;
  financialBalance?: number;
  financiallyBlocked?: boolean;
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
  batchId?: string;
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
// ---- Bulk student import ----
export interface ImportBatch {
  id: string;
  code: string;
  name: string;
  program: string;
  free: number | null;
  classes: { id: string; name: string; semester: string; free: number | null }[];
}

export interface ImportTarget {
  batchId: string;
  sectionId?: string;
  file: File;
}

export interface ImportPreview {
  rows: { row: number; firstName: string; lastName: string; email: string; errors: string[] }[];
  blockers: string[];
  valid: number;
}

export interface ImportResult {
  students: { id: string; studentId: string; name: string; email: string }[];
  skipped: { row: number; email: string; errors: string[] }[];
  placementError?: string;
  password: string;
}

const importForm = ({ batchId, sectionId, file }: ImportTarget) => {
  const form = new FormData();
  form.append('batchId', batchId);
  if (sectionId) form.append('sectionId', sectionId);
  form.append('file', file);
  return form;
};

export const importOptions = () => api<ImportBatch[]>('/api/v1/registrar/students/import/options');
export const previewImport = (target: ImportTarget) =>
  api<ImportPreview>('/api/v1/registrar/students/import/preview', { method: 'POST', body: importForm(target) });
export const importStudents = (target: ImportTarget) =>
  api<ImportResult>('/api/v1/registrar/students/import', { method: 'POST', body: importForm(target) });
