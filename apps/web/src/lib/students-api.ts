import { api } from './api';
import { Paginated } from '@university-erp/shared';

export type StudentStatus =
  | 'ACTIVE'
  | 'SUSPENDED'
  | 'GRADUATED'
  | 'ALUMNI'
  | 'TRANSFERRED_OUT'
  | 'INACTIVE';

export interface StudentListRow {
  id: string;
  studentId: string;
  status: StudentStatus;
  program: string | null;
  programId: string | null;
  department: string | null;
  yearOfStudy: number | null;
  intakeYear: string | null;
  currentGpa: number | null;
  enrollmentDate: string | null;
  campus: { id: string; name: string } | null;
  currentSemester: { id: string; name: string; code: string; academicYear: { id: string; name: string } } | null;
  user: { id: string; email: string; firstName: string; lastName: string };
}

export interface Guardian {
  id: string;
  name: string;
  relationship: string;
  phone: string | null;
  email: string | null;
  occupation: string | null;
  primaryContact: boolean;
}

export interface StudentDocument {
  id: string;
  category: string;
  name: string;
  url: string | null;
  mimeType: string | null;
  size: number | null;
  verified: boolean;
  uploadedAt: string;
}

export interface MedicalRecord {
  id: string;
  bloodGroup: string | null;
  conditions: string[];
  allergies: string[];
  medications: string[];
  immunizations: string[];
  emergencyName: string | null;
  emergencyPhone: string | null;
  emergencyRelation: string | null;
}

export interface StudentTransfer {
  id: string;
  fromCampusId: string | null;
  toCampusId: string | null;
  reason: string | null;
  status: string;
  notes: string | null;
  createdAt: string;
}

export interface StudentSuspension {
  id: string;
  reason: string;
  startDate: string;
  endDate: string | null;
  status: string;
}

export interface StudentGraduation {
  id: string;
  degree: string | null;
  classification: string | null;
  ceremonyDate: string | null;
  awardDate: string | null;
  notes: string | null;
}

export interface StudentDetail {
  id: string;
  studentId: string;
  status: StudentStatus;
  program: string | null;
  programId: string | null;
  department: string | null;
  yearOfStudy: number | null;
  intakeYear: string | null;
  currentGpa: number | null;
  enrollmentDate: string | null;
  dateOfBirth: string | null;
  gender: string | null;
  nationalId: string | null;
  phone: string | null;
  address: string | null;
  campusId: string | null;
  campus: { id: string; name: string } | null;
  currentSemester: { id: string; name: string; code: string; academicYear: { id: string; name: string } } | null;
  user: { id: string; email: string; firstName: string; lastName: string; avatarUrl: string | null };
  guardians: Guardian[];
  documents: StudentDocument[];
  medical: MedicalRecord | null;
  transfers: StudentTransfer[];
  suspensions: StudentSuspension[];
  graduation: StudentGraduation | null;
}

export const listStudents = (params: {
  search?: string;
  status?: StudentStatus | '';
  intakeYear?: string;
  facultyId?: string;
  departmentId?: string;
  courseId?: string;
  programId?: string;
  page?: number;
  limit?: number;
}) => {
  const qs = new URLSearchParams();
  if (params.search) qs.set('search', params.search);
  if (params.status) qs.set('status', params.status);
  if (params.intakeYear) qs.set('intakeYear', params.intakeYear);
  if (params.facultyId) qs.set('facultyId', params.facultyId);
  if (params.departmentId) qs.set('departmentId', params.departmentId);
  if (params.courseId) qs.set('courseId', params.courseId);
  if (params.programId) qs.set('programId', params.programId);
  qs.set('page', String(params.page ?? 1));
  qs.set('limit', String(params.limit ?? 20));
  return api<Paginated<StudentListRow>>(`/api/v1/students?${qs.toString()}`);
};

export const getStudent = (id: string) =>
  api<StudentDetail>(`/api/v1/students/${id}`);

export const createStudent = (body: Record<string, unknown>) =>
  api<StudentDetail>('/api/v1/students', { method: 'POST', body });

export const updateStudent = (id: string, body: Record<string, unknown>) =>
  api<StudentDetail>(`/api/v1/students/${id}`, { method: 'PATCH', body });

export const addGuardian = (id: string, body: Record<string, unknown>) =>
  api<Guardian>(`/api/v1/students/${id}/guardians`, { method: 'POST', body });

export const removeGuardian = (id: string, guardianId: string) =>
  api<{ removed: boolean }>(`/api/v1/students/${id}/guardians/${guardianId}`, { method: 'DELETE' });

export const addDocument = (id: string, body: Record<string, unknown>) =>
  api<StudentDocument>(`/api/v1/students/${id}/documents`, { method: 'POST', body });

export const verifyDocument = (id: string, documentId: string, verified: boolean) =>
  api<{ verified: boolean }>(`/api/v1/students/${id}/documents/${documentId}/verify`, {
    method: 'PATCH',
    body: { verified },
  });

export const removeDocument = (id: string, documentId: string) =>
  api<{ removed: boolean }>(`/api/v1/students/${id}/documents/${documentId}`, { method: 'DELETE' });

export const upsertMedical = (id: string, body: Record<string, unknown>) =>
  api<MedicalRecord>(`/api/v1/students/${id}/medical`, { method: 'PUT', body });

export const createTransfer = (id: string, body: Record<string, unknown>) =>
  api<StudentTransfer>(`/api/v1/students/${id}/transfers`, { method: 'POST', body });

export const updateTransfer = (id: string, transferId: string, body: Record<string, unknown>) =>
  api<StudentTransfer>(`/api/v1/students/${id}/transfers/${transferId}`, { method: 'PATCH', body });

export const suspendStudent = (id: string, body: Record<string, unknown>) =>
  api<StudentSuspension>(`/api/v1/students/${id}/suspend`, { method: 'POST', body });

export const revokeSuspension = (id: string, suspensionId: string) =>
  api<{ revoked: boolean }>(`/api/v1/students/${id}/suspensions/${suspensionId}/revoke`, { method: 'POST' });

export const graduateStudent = (id: string, body: Record<string, unknown>) =>
  api<StudentGraduation>(`/api/v1/students/${id}/graduate`, { method: 'POST', body });

const ACCESS_KEY = 'erp_access';

export async function downloadStudentDocument(url: string, fileName: string) {
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem(ACCESS_KEY) : null;
  const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000'}${url}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error(`Could not download file (${res.status})`);
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = fileName || 'document';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objectUrl);
}