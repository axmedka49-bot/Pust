import { api } from './api';

export interface Course {
  id: string;
  code: string;
  title: string;
  credits: number;
  department: string | null;
  lecturer: string | null;
  semester: string | null;
}

export interface AttendanceRecord {
  id: string;
  courseId: string;
  date: string;
  status: string;
  course: { id: string; code: string; title: string };
}

export interface AttendanceSummary {
  courseId: string;
  code: string;
  title: string;
  total: number;
  present: number;
  late: number;
  absent: number;
  excused: number;
  attendanceRate: number;
}

export interface Submission {
  id: string;
  status: string;
  content: string | null;
  url: string | null;
  fileName: string | null;
  submittedAt: string | null;
  grade: number | null;
  feedback: string | null;
  reopenedAt?: string | null;
}

export interface AssignmentItem {
  id: string;
  title: string;
  description: string | null;
  type: string;
  dueAt: string;
  maxMarks: number;
  createdAt: string;
  course: { id: string; code: string; title: string };
  submission: Submission | null;
}

export interface AssignmentOption {
  id: string;
  text: string;
}

export interface AssignmentQuestion {
  id: string;
  prompt: string;
  points: number;
  options: AssignmentOption[];
}

export interface AssignmentAnswerRow {
  questionId: string;
  optionId: string | null;
  optionText?: string | null;
  textAnswer: string | null;
  isCorrect: boolean;
}

export interface AssignmentDetail {
  id: string;
  title: string;
  description: string | null;
  type: string;
  dueAt: string;
  maxMarks: number;
  allowLate: boolean;
  weightPct: number;
  class: string | null;
  deadlineStatus: string;
  course: { id: string; code: string; title: string };
  questions: AssignmentQuestion[];
  submission: (Submission & { answers?: AssignmentAnswerRow[] }) | null;
}

export interface ResultItem {
  id: string;
  semester: string | null;
  score: number;
  grade: string | null;
  points: number;
  credits: number;
  course: { id: string; code: string; title: string; credits: number };
}

export interface Invoice {
  id: string;
  item: string;
  description: string | null;
  amount: number;
  paidAmount: number;
  dueDate: string | null;
  status: string;
  createdAt: string;
  payments: { id: string; amount: number; method: string; ref: string | null; paidAt: string }[];
  installments?: { seq: number; amount: number; dueDate: string }[];
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string | null;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface MyProfile {
  studentId: string;
  status: string;
  user: { firstName: string; lastName: string; email: string };
  program: string | null;
  department: string | null;
  campus: { name: string } | null;
  yearOfStudy: number | null;
  currentSemester: { name: string; academicYear: { name: string } } | null;
  currentGpa: number | null;
}

export const getMyProfile = () => api<MyProfile>('/api/v1/students/me/profile');
export const getMyCourses = () => api<{ studentId: string; courses: Course[] }>('/api/v1/students/me/courses');
export const getMyAttendance = () =>
  api<{ studentId: string; records: AttendanceRecord[]; summaries: AttendanceSummary[] }>('/api/v1/students/me/attendance');
export const getMyAssignments = () =>
  api<{ studentId: string; assignments: AssignmentItem[] }>('/api/v1/students/me/assignments');
export const getAssignmentDetail = (id: string) =>
  api<AssignmentDetail>(`/api/v1/students/me/assignments/${id}`);
export interface ResultSemester {
  id: string;
  name: string;
  academicYear: string;
  isActive: boolean;
}

export interface CurrentSemester {
  id: string;
  name: string;
  code: string;
  number: number;
  academicYear: { id: string; name: string };
}

export const getCurrentSemester = () =>
  api<{ semester: CurrentSemester | null }>('/api/v1/students/me/current-semester');

const semesterQuery = (semesterId?: string) => (semesterId ? `?semesterId=${encodeURIComponent(semesterId)}` : '');

export const getMyResults = (semesterId?: string) =>
  api<{ studentId: string; results: ResultItem[]; semesters: ResultSemester[]; withheld?: boolean; message?: string }>(
    `/api/v1/students/me/results${semesterQuery(semesterId)}`,
  );

export interface MyExamMark {
  examId: string;
  title: string;
  type: string;
  maxMarks: number;
  weightPct: number | null;
  score: number;
  remarks: string | null;
  date: string | null;
  status: string;
}
export interface MyAssessmentItem {
  id: string;
  name: string;
  score: number;
  maxMarks: number;
}
export interface MyExamMarksCourse {
  course: { id: string; code: string; title: string };
  exams: MyExamMark[];
  items: MyAssessmentItem[];
}
export interface MyExamMarksSemester {
  id: string;
  name: string;
  academicYear: string;
  isActive: boolean;
  courses: MyExamMarksCourse[];
}
export const getMyExamMarks = (semesterId?: string) =>
  api<{
    studentId: string;
    semesters: MyExamMarksSemester[];
    /** Final exam marks are held until the balance is paid. */
    finalWithheld?: string;
    withheld?: boolean;
    message?: string;
  }>(`/api/v1/students/me/exam-marks${semesterQuery(semesterId)}`);
export const getMyTranscript = () =>
  api<{ studentId: string; name: string; program: string | null; gpa: string; totalCredits: number; results: ResultItem[]; withheld?: boolean; message?: string }>(
    '/api/v1/students/me/transcript',
  );
export const getMyFees = () =>
  api<{
    studentId: string;
    totalBilled: number;
    totalPaid: number;
    totalDue: number;
    invoices: Invoice[];
  }>('/api/v1/students/me/fees');
export const getMyNotifications = () =>
  api<{ studentId: string; unread: number; notifications: NotificationItem[] }>('/api/v1/students/me/notifications');
export const submitAssignment = (
  id: string,
  content: string,
  file?: File | null,
  answers?: { questionId: string; text?: string; optionId?: string }[],
) => {
  const form = new FormData();
  if (content) form.append('content', content);
  if (file) form.append('file', file);
  if (answers && answers.length) form.append('answers', JSON.stringify(answers));
  return api<Submission>(`/api/v1/students/me/assignments/${id}/submit`, { method: 'POST', body: form });
};
export const markNotificationRead = (id: string) =>
  api<NotificationItem>(`/api/v1/students/me/notifications/${id}/read`, { method: 'PATCH' });

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';
const ACCESS_KEY = 'erp_access';

export async function downloadMyPaymentReceipt(paymentId: string, fileName?: string) {
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem(ACCESS_KEY) : null;
  const res = await fetch(`${API_URL}/api/v1/students/me/payments/${paymentId}/receipt`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error(`Could not download receipt (${res.status})`);
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = fileName || `receipt-${paymentId.slice(-6)}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objectUrl);
}