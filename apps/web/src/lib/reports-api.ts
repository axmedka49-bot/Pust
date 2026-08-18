import { api, getAccessToken, API_URL } from './api';

export type ReportKind =
  | 'admissions'
  | 'students'
  | 'attendance'
  | 'finance'
  | 'revenue'
  | 'hr'
  | 'academics'
  | 'faculty';

export type ReportFormat = 'csv' | 'xlsx' | 'pdf';

export interface CountRow {
  count: number;
  [label: string]: string | number;
}

export interface AdmissionsReport {
  total: number;
  pending: number;
  reviewing: number;
  approved: number;
  enrolled: number;
  rejected: number;
  withdrawn: number;
  decisionRate: number;
  approvalRate: number;
  conversionRate: number;
  byStatus: { status: string; count: number }[];
  bySource: { source: string; count: number }[];
  byCampus: { campus: string; count: number }[];
  byProgram: { program: string; count: number }[];
  byMonth: { month: string; count: number }[];
}

export interface StudentsReport {
  total: number;
  active: number;
  inactivePct: number;
  byStatus: { status: string; count: number }[];
  byGender: { gender: string; count: number }[];
  byYearOfStudy: { year: string; count: number }[];
  byCampus: { campus: string; count: number }[];
  byProgram: { program: string; count: number }[];
  byIntake: { year: string; count: number }[];
}

export interface AttendanceReport {
  total: number;
  present: number;
  late: number;
  absent: number;
  excused: number;
  presentPct: number;
  byStatus: { status: string; count: number }[];
  byCourse: { course: string; PRESENT: number; LATE: number; ABSENT: number; EXCUSED: number; total: number; presentPct: number }[];
  byProgram: { program: string; total: number; presentPct: number }[];
  monthly: { label: string; presentPct: number }[];
}

export interface FinanceReport {
  totalBilled: number;
  totalCollected: number;
  totalOutstanding: number;
  totalInvoices: number;
  paidCount: number;
  partialCount: number;
  pendingCount: number;
  overdueCount: number;
  collectionRate: number;
  byFeeType: { feeType: string; billed: number; collected: number; outstanding: number }[];
  byStatus: { status: string; invoices: number }[];
}

export interface RevenueReport {
  totalBilled: number;
  totalCollected: number;
  totalOutstanding: number;
  collectionRate: number;
  totalPayments: number;
  byFeeType: { feeType: string; billed: number; collected: number }[];
  monthly: { label: string; billed: number; collected: number }[];
  outstandingAging: { bucket: string; amount: number }[];
}

export interface HrReport {
  totalEmployees: number;
  activeEmployees: number;
  attritionHint: number;
  byDepartment: { department: string; count: number }[];
  byEmploymentType: { type: string; count: number }[];
  contracts: { status: string; contracts: number }[];
  leaveByStatus: { status: string; count: number; days: number }[];
  leaveByType: { type: string; count: number; days: number }[];
  leaveDaysUsed: number;
  leaveApprovedDays: number;
  avgPerformanceScore: number;
  performanceByRating: { rating: string; count: number }[];
  recruitment: {
    jobPostings: number;
    applications: number;
    hired: number;
    funnel: { status: string; applications: number }[];
  };
}

export interface AcademicsReport {
  total: number;
  passRate: number;
  avgScore: number;
  avgPoints: number;
  gradeDistribution: { grade: string; count: number }[];
  byCourse: { course: string; count: number; avgScore: number; passRate: number }[];
  byProgram: { program: string; count: number; avgPoints: number }[];
  byYearOfStudy: { year: string; count: number; avgPoints: number }[];
}

export interface FacultyReport {
  totalLecturers: number;
  activeCourses: number;
  totalEnrollments: number;
  avgAttendancePct: number;
  byDepartment: { department: string; lecturers: number; courses: number; avgScore: number | null; attendancePct: number | null }[];
  topByScore: FacultyLecturer[];
  byWorkload: FacultyLecturer[];
  lecturers: FacultyLecturer[];
}

export interface FacultyLecturer {
  name: string;
  department: string;
  courseCount: number;
  studentCount: number;
  avgScore: number | null;
  avgAttendancePct: number | null;
}

// ---- Report queries ----
export function admissionsReport() {
  return api<AdmissionsReport>('/api/v1/reports/admissions');
}
export function studentsReport() {
  return api<StudentsReport>('/api/v1/reports/students');
}
export function attendanceReport() {
  return api<AttendanceReport>('/api/v1/reports/attendance');
}
export function financeReport() {
  return api<FinanceReport>('/api/v1/reports/finance');
}
export function revenueReport() {
  return api<RevenueReport>('/api/v1/reports/revenue');
}
export function hrReport() {
  return api<HrReport>('/api/v1/reports/hr');
}
export function academicsReport() {
  return api<AcademicsReport>('/api/v1/reports/academics');
}
export function facultyReport() {
  return api<FacultyReport>('/api/v1/reports/faculty');
}

export const reportQueryFns: Record<ReportKind, () => Promise<unknown>> = {
  admissions: admissionsReport,
  students: studentsReport,
  attendance: attendanceReport,
  finance: financeReport,
  revenue: revenueReport,
  hr: hrReport,
  academics: academicsReport,
  faculty: facultyReport,
};

/** Download a report file (authenticated) and trigger a browser download. */
export async function downloadReport(kind: ReportKind, format: ReportFormat) {
  const token = getAccessToken();
  const res = await fetch(`${API_URL}/api/v1/reports/export?type=${kind}&format=${format}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(
      (data as { message?: string })?.message ?? `Export failed (${res.status})`,
    );
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${kind}-report.${format}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}