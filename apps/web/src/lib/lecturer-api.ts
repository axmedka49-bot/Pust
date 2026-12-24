import { api } from './api';

export interface LecturerOverview {
  lecturer: { id: string; name: string; email: string };
  courses: { id: string; code: string; title: string }[];
  courseCount: number;
  studentCount: number;
  assignmentCount: number;
  pendingGradingCount: number;
  messageCount: number;
}

export interface LecturerCourse {
  id: string;
  code: string;
  title: string;
  credits: number | null;
  department: string | null;
  faculty: string | null;
  students: number;
  assignments: number;
}

export interface LecturerMyCourses {
  lecturer: { id: string; name: string; email: string };
  courseCount: number;
  studentCount: number;
  assignmentCount: number;
  pendingGradingCount: number;
  courses: LecturerCourse[];
}

export interface TimetableSlot {
  id: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  date: string | null;
  title: string | null;
  notes: string | null;
  course: { id: string; code: string; title: string } | null;
  room: { id: string; code: string; name: string } | null;
  section: { name: string; batch: { code: string } } | null;
  semester: { id: string; name: string } | null;
}

export interface LecturerTimetable {
  weekly: TimetableSlot[];
  upcoming: TimetableSlot[];
}

export interface AttendanceStudent {
  studentProfileId: string;
  studentId: string;
  name: string;
  status: string | null;
  /** Finance has stopped attendance for this student (unpaid fees). */
  blocked?: boolean;
}

export interface AttendanceView {
  course: { id: string; code: string; title: string };
  date: string;
  /** True when attendance records already exist for this date (session already taken). */
  taken: boolean;
  roster: AttendanceStudent[];
  sessions: string[];
  summary: Record<string, number>;
}

export interface SaveAttendanceResult {
  ok: boolean;
  saved: number;
  /** Students left out because finance stopped their attendance. */
  skipped?: number;
  summary: Record<string, number>;
}

export interface AssignmentSummary {
  id: string;
  title: string;
  description: string | null;
  type: string;
  questions: { prompt: string; points: number; options: { text: string; isCorrect: boolean }[] }[];
  dueAt: string;
  maxMarks: number;
  published: boolean;
  allowLate: boolean;
  weightPct: number;
  class: string | null;
  course: { id: string; code: string; title: string };
  semester: { id: string; name: string; code: string } | null;
  submittedCount: number;
  gradedCount: number;
  totalStudents: number;
}

export interface SemesterRef {
  id: string;
  name: string;
  code: string;
  isActive: boolean;
}

export interface AssignmentQuestionOptionInput {
  text: string;
  isCorrect?: boolean;
}

export interface AssignmentQuestionInput {
  prompt: string;
  points?: number;
  options?: AssignmentQuestionOptionInput[];
}

export interface AssignmentPayload {
  title: string;
  courseId: string;
  semesterId?: string;
  class?: string;
  type?: string;
  description?: string;
  dueAt: string;
  maxMarks?: number;
  published?: boolean;
  allowLate?: boolean;
  weightPct?: number;
  questions?: AssignmentQuestionInput[];
}

export interface AssignmentCandidate {
  studentProfileId: string;
  studentId: string;
  name: string;
}

export interface GradingOption {
  id: string;
  text: string;
  isCorrect: boolean;
}

export interface GradingQuestion {
  id: string;
  prompt: string;
  points: number;
  options: GradingOption[];
}

export interface GradingAnswer {
  questionId: string;
  prompt: string;
  points: number;
  textAnswer: string | null;
  optionId: string | null;
  optionText: string | null;
  isCorrect: boolean;
}

export interface GradingRosterRow {
  id: string | null;
  studentProfileId: string;
  studentId: string;
  name: string;
  content: string | null;
  url: string | null;
  fileName: string | null;
  submittedAt: string | null;
  status: string;
  grade: number | null;
  feedback: string | null;
  attempts: number;
  answers: GradingAnswer[];
}

export interface AssignmentGradingView {
  assignment: {
    id: string;
    title: string;
    type: string;
    description: string | null;
    maxMarks: number;
    dueAt: string;
    class: string | null;
  };
  questions: GradingQuestion[];
  roster: GradingRosterRow[];
  submittedCount: number;
  gradedCount: number;
}

export interface SubmissionRow {
  id: string;
  studentProfileId: string;
  studentId: string;
  name: string;
  content: string | null;
  url: string | null;
  fileName: string | null;
  submittedAt: string | null;
  status: string;
  grade: number | null;
  feedback: string | null;
  attempts: number;
}

export interface GradeEntryCourse {
  id: string;
  code: string;
  title: string;
  students: number;
}

export interface GradeEntryTemplate {
  id: string;
  type: string;
  label: string;
  maxMarks: number;
}

export interface ProgramLite {
  id: string;
  code: string;
  name: string;
}

export interface GradeEntrySession {
  exam: ExamRow & { status: string };
  semester?: { id: string; name: string; code: string };
  course: { id: string; code: string; title: string };
  program: { id: string; code: string; name: string };
  roster: ExamRosterRow[];
  items: { id: string; name: string; maxMarks: number }[];
  assessmentMax: number;
}

export interface ExamRow {
  id: string;
  title: string;
  type: string;
  maxMarks: number;
  date: string | null;
  status: string;
}

export interface ExamRosterRow {
  studentProfileId: string;
  studentId: string;
  name: string;
  score: number | null;
  remarks: string | null;
  itemScores?: Record<string, number | null>;
}

export interface ProgressStudent {
  studentProfileId: string;
  studentId: string;
  name: string;
  attendance: { total: number; present: number; late: number; rate: number | null };
  assignmentAvg: number | null;
  result: { score: number; grade: string | null; points: number } | null;
}

export interface MessageConversation {
  studentProfileId: string;
  studentId: string;
  name: string;
  lastMessage: string;
  messageCount: number;
  unread: number;
  lastAt: string;
}

export interface ThreadMessage {
  id: string;
  subject: string | null;
  body: string;
  readAt: string | null;
  createdAt: string;
}

export interface RecipientCourse {
  courseId: string;
  code: string;
  students: { studentProfileId: string; studentId: string; name: string }[];
}

export const getLecturerOverview = () => api<LecturerOverview>('/api/v1/lecturers/me/overview');
export const getLecturerMyCourses = () => api<LecturerMyCourses>('/api/v1/lecturers/me/courses');
export const getLecturerTimetable = () => api<LecturerTimetable>('/api/v1/lecturers/me/timetable');

export const getCourseAttendance = (courseId: string, date?: string) =>
  api<AttendanceView>(
    `/api/v1/lecturers/me/courses/attendance/${courseId}${date ? `?date=${date}` : ''}`,
  );
export const saveCourseAttendance = (
  courseId: string,
  date: string,
  records: { studentProfileId: string; status: string }[],
) =>
  api<SaveAttendanceResult>(`/api/v1/lecturers/me/courses/attendance/${courseId}`, {
    method: 'POST',
    body: { date, records },
  });

export const getLecturerAssignments = (params?: { courseId?: string; semesterId?: string; class?: string }) => {
  const qs = new URLSearchParams();
  if (params?.courseId) qs.set('courseId', params.courseId);
  if (params?.semesterId) qs.set('semesterId', params.semesterId);
  if (params?.class) qs.set('class', params.class);
  const query = qs.toString();
  return api<{ assignments: AssignmentSummary[] }>(`/api/v1/lecturers/me/assignments${query ? `?${query}` : ''}`);
};
export const getLecturerAssignmentSemesters = () =>
  api<{ data: SemesterRef[] }>('/api/v1/lecturers/me/assignments/semesters');
export const getLecturerAssignmentClasses = () =>
  api<{ data: string[] }>('/api/v1/lecturers/me/assignments/classes');
export const getAssignmentRoster = (courseId: string, semesterId?: string, classFilter?: string) => {
  const qs = new URLSearchParams({ courseId });
  if (semesterId) qs.set('semesterId', semesterId);
  if (classFilter) qs.set('class', classFilter);
  return api<{ students: AssignmentCandidate[] }>(`/api/v1/lecturers/me/assignments/roster?${qs.toString()}`);
};
export const createLecturerAssignment = (payload: AssignmentPayload) =>
  api<AssignmentSummary>('/api/v1/lecturers/me/assignments', { method: 'POST', body: payload });
export const updateLecturerAssignment = (id: string, payload: Partial<AssignmentPayload>) =>
  api<AssignmentSummary>(`/api/v1/lecturers/me/assignments/${id}`, { method: 'PATCH', body: payload });
export const deleteLecturerAssignment = (id: string) =>
  api<{ success: boolean }>(`/api/v1/lecturers/me/assignments/${id}`, { method: 'DELETE' });
export const getAssignmentSubmissions = (assignmentId: string) =>
  api<AssignmentGradingView>(`/api/v1/lecturers/me/assignments/${assignmentId}/submissions`);
export const gradeAssignmentSubmission = (
  assignmentId: string,
  submissionId: string,
  payload: { grade?: number; feedback?: string },
) =>
  api<SubmissionRow>(`/api/v1/lecturers/me/assignments/${assignmentId}/submissions/${submissionId}/grade`, {
    method: 'POST',
    body: payload,
  });
export const reopenAssignmentSubmission = (assignmentId: string, submissionId: string) =>
  api<{ success: boolean; submissionId: string }>(
    `/api/v1/lecturers/me/assignments/${assignmentId}/submissions/${submissionId}/reopen`,
    { method: 'POST' },
  );

export const getGradeEntryCourses = () =>
  api<{ courses: GradeEntryCourse[] }>('/api/v1/lecturers/me/grade-entry/courses');
export const getGradeEntryTemplates = () =>
  api<{ templates: GradeEntryTemplate[] }>('/api/v1/lecturers/me/grade-entry/templates');
export const getGradeEntryPrograms = () =>
  api<{ programs: ProgramLite[] }>('/api/v1/lecturers/me/grade-entry/programs');
export const getGradeEntryProgramCourses = (programId: string) =>
  api<{ courses: GradeEntryCourse[] }>(`/api/v1/lecturers/me/grade-entry/programs/${programId}/courses`);
export const getGradeEntrySession = (templateId: string, programId: string, courseId: string) =>
  api<GradeEntrySession>(
    `/api/v1/lecturers/me/grade-entry/session?templateId=${templateId}&programId=${programId}&courseId=${courseId}`,
  );
export const getCourseExams = (courseId: string) =>
  api<{ exams: ExamRow[] }>(`/api/v1/lecturers/me/grade-entry/courses/${courseId}/exams`);
export const getExamRoster = (examId: string) =>
  api<{ exam: { id: string; title: string; type: string; maxMarks: number }; course: { id: string; code: string; title: string }; roster: ExamRosterRow[] }>(
    `/api/v1/lecturers/me/grade-entry/exams/${examId}/roster`,
  );
export const saveExamMarks = (examId: string, marks: { studentProfileId: string; score?: number; remarks?: string }[]) =>
  api<{ ok: boolean; entered: number }>(`/api/v1/lecturers/me/grade-entry/exams/${examId}/marks`, {
    method: 'POST',
    body: { marks },
  });

export const saveItemScores = (examId: string, scores: { itemId: string; studentProfileId: string; score: number | null }[]) =>
  api<{ ok: boolean; entered: number }>(`/api/v1/lecturers/me/grade-entry/exams/${examId}/items`, {
    method: 'POST',
    body: { scores },
  });

export const getCourseProgress = (courseId: string) =>
  api<{ course: { id: string; code: string; title: string }; students: ProgressStudent[] }>(
    `/api/v1/lecturers/me/courses/${courseId}/progress`,
  );

export const getLecturerMessages = () => api<{ conversations: MessageConversation[] }>('/api/v1/lecturers/me/messages');
export const getMessageRecipients = () =>
  api<{ courses: RecipientCourse[]; students: { studentProfileId: string; studentId: string; name: string }[] }>(
    '/api/v1/lecturers/me/messages/recipients',
  );
export const getMessageThread = (studentProfileId: string) =>
  api<{ student: { studentProfileId: string; studentId: string; name: string }; messages: ThreadMessage[] }>(
    `/api/v1/lecturers/me/messages/${studentProfileId}`,
  );
/** Give a studentProfileId for one student, or a courseId and/or semesterId for a whole group. */
export const sendLecturerMessage = (payload: {
  studentProfileId?: string;
  courseId?: string;
  semesterId?: string;
  subject?: string;
  body: string;
}) =>
  api<{ sent: number }>('/api/v1/lecturers/me/messages', { method: 'POST', body: payload });

const ACCESS_KEY = 'erp_access';

export async function downloadAssignmentFile(url: string, fileName: string) {
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem(ACCESS_KEY) : null;
  const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000'}${url}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error(`Could not download file (${res.status})`);
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = fileName || 'assignment-file';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objectUrl);
}