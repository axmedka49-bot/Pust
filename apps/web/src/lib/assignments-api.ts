import { api } from './api';

export type AssignmentDeadlineStatus = 'OPEN' | 'CLOSED' | 'OVERDUE';

export interface AssignmentRow {
  id: string;
  title: string;
  description: string | null;
  dueAt: string;
  maxMarks: number;
  published: boolean;
  allowLate: boolean;
  deadlineStatus: AssignmentDeadlineStatus;
  submittedCount: number;
  gradedCount: number;
  totalStudents: number;
  course: { id: string; code: string; title: string };
}

export interface AssignmentListResponse {
  data: AssignmentRow[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export const listAssignments = (params: {
  page?: number;
  limit?: number;
  courseId?: string;
  status?: string;
  search?: string;
}) => {
  const query = new URLSearchParams();
  if (params.page) query.set('page', String(params.page));
  if (params.limit) query.set('limit', String(params.limit));
  if (params.courseId) query.set('courseId', params.courseId);
  if (params.status) query.set('status', params.status);
  if (params.search) query.set('search', params.search);
  const qs = query.toString();
  return api<AssignmentListResponse>(`/api/v1/assignments${qs ? `?${qs}` : ''}`);
};