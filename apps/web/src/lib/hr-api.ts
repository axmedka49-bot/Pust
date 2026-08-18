import { api } from './api';
import type { PayrollItemRow, PayrollRun } from './finance-api';

export type { PayrollItemRow, PayrollRun };

export type EmploymentType = 'FULL_TIME' | 'PART_TIME' | 'FIXED_TERM' | 'INTERNSHIP' | 'CONSULTANCY';
export type ContractStatus = 'DRAFT' | 'ACTIVE' | 'EXPIRED' | 'TERMINATED';
export type LeaveType = 'ANNUAL' | 'SICK' | 'MATERNITY' | 'PATERNITY' | 'UNPAID' | 'STUDY' | 'COMPASSIONATE' | 'OTHER';
export type LeaveStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
export type PerformanceRating = 'EXCELLENT' | 'GOOD' | 'SATISFACTORY' | 'NEEDS_IMPROVEMENT' | 'UNSATISFACTORY';
export type PerformanceStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED';
export type JobType = 'FULL_TIME' | 'PART_TIME' | 'CONTRACT' | 'INTERNSHIP' | 'REMOTE';
export type JobStatus = 'DRAFT' | 'PUBLISHED' | 'ON_HOLD' | 'CLOSED';
export type ApplicationStatus = 'PENDING' | 'REVIEWING' | 'SHORTLISTED' | 'INTERVIEW' | 'OFFERED' | 'HIRED' | 'REJECTED' | 'WITHDRAWN';
export type Gender = 'MALE' | 'FEMALE' | 'OTHER' | 'NOT_SPECIFIED';

export interface EmployeeRef {
  id: string;
  employeeId: string;
  firstName: string;
  lastName: string;
  designation: string | null;
}

export interface HrEmployee {
  id: string;
  employeeId: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  designation: string | null;
  department: string | null;
  employmentType: EmploymentType;
  baseSalary: number;
  hireDate: string | null;
  gender: Gender | null;
  nationalId: string | null;
  managerId: string | null;
  active: boolean;
  campus: { id: string; name: string } | null;
  manager: EmployeeRef | null;
  _count?: { contracts?: number; leaveRequests?: number };
}

export interface Contract {
  id: string;
  contractNo: string;
  employeeId: string;
  type: EmploymentType;
  title: string | null;
  startDate: string;
  endDate: string | null;
  salary: number;
  probationDays: number;
  status: ContractStatus;
  signedByEmployee: boolean;
  signedByEmployer: boolean;
  notes: string | null;
  employee: EmployeeRef;
}

export interface LeaveRequest {
  id: string;
  employeeId: string;
  type: LeaveType;
  startDate: string;
  endDate: string;
  days: number;
  reason: string | null;
  status: LeaveStatus;
  approvedBy: string | null;
  approvedAt: string | null;
  rejectedReason: string | null;
  employee: EmployeeRef;
}

export interface LeaveBalance {
  id: string;
  employeeId: string;
  year: number;
  type: LeaveType;
  entitlement: number;
  used: number;
  employee: EmployeeRef;
}

export interface PerformanceReview {
  id: string;
  employeeId: string;
  period: string;
  startDate: string | null;
  endDate: string | null;
  rating: PerformanceRating;
  score: number | null;
  achievements: string | null;
  improvements: string | null;
  status: PerformanceStatus;
  reviewedBy: string | null;
  reviewedAt: string | null;
  employee: EmployeeRef;
}

export interface JobPosting {
  id: string;
  title: string;
  department: string | null;
  location: string | null;
  type: JobType;
  description: string | null;
  requirements: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  deadline: string | null;
  status: JobStatus;
  postedBy: string | null;
  createdAt: string;
  _count?: { applications?: number };
  applications?: JobApplication[];
}

export interface JobApplication {
  id: string;
  jobPostingId: string;
  applicantName: string;
  email: string;
  phone: string | null;
  cvUrl: string | null;
  coverLetter: string | null;
  status: ApplicationStatus;
  notes: string | null;
  createdAt: string;
  jobPosting: { id: string; title: string; department: string | null };
}

export interface Paginated<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
}

function qs(params?: Record<string, unknown>) {
  return new URLSearchParams(
    Object.entries(params ?? {}).filter(([, v]) => v !== undefined && v !== null && v !== '') as [string, string][],
  ).toString();
}

// ---- Employees ----
export function listEmployees(params?: {
  search?: string;
  department?: string;
  employmentType?: EmploymentType;
  active?: string;
}) {
  const q = qs(params);
  return api<HrEmployee[]>(`/api/v1/hr/employees${q ? `?${q}` : ''}`);
}

export function getEmployee(id: string) {
  return api<HrEmployee & {
    contracts?: Contract[];
    leaveBalances?: LeaveBalance[];
    leaveRequests?: LeaveRequest[];
    performanceReviews?: PerformanceReview[];
    subordinates?: EmployeeRef[];
  }>(`/api/v1/hr/employees/${id}`);
}

export function createEmployee(data: {
  employeeId: string;
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  designation?: string;
  department?: string;
  campusId?: string;
  employmentType?: EmploymentType;
  baseSalary?: number;
  hireDate?: string;
  gender?: Gender;
  nationalId?: string;
  managerId?: string;
  bankName?: string;
  bankAccount?: string;
}) {
  return api<HrEmployee>('/api/v1/hr/employees', { method: 'POST', body: data });
}

export function updateEmployee(id: string, data: Record<string, unknown>) {
  return api<HrEmployee>(`/api/v1/hr/employees/${id}`, { method: 'PATCH', body: data });
}

// ---- Contracts ----
export function listContracts(params?: { employeeId?: string; status?: ContractStatus }) {
  const q = qs(params);
  return api<Contract[]>(`/api/v1/hr/contracts${q ? `?${q}` : ''}`);
}

export function createContract(data: {
  contractNo: string;
  employeeId: string;
  type?: EmploymentType;
  title?: string;
  startDate: string;
  endDate?: string;
  salary?: number;
  probationDays?: number;
  notes?: string;
}) {
  return api<Contract>('/api/v1/hr/contracts', { method: 'POST', body: data });
}

export function updateContract(id: string, data: Record<string, unknown>) {
  return api<Contract>(`/api/v1/hr/contracts/${id}`, { method: 'PATCH', body: data });
}

export function activateContract(id: string) {
  return api<Contract>(`/api/v1/hr/contracts/${id}/activate`, { method: 'POST' });
}

export function terminateContract(id: string) {
  return api<Contract>(`/api/v1/hr/contracts/${id}/terminate`, { method: 'POST' });
}

// ---- Leave ----
export function listLeave(params?: {
  employeeId?: string;
  status?: LeaveStatus;
  type?: LeaveType;
  page?: number;
  limit?: number;
}) {
  const q = qs(params);
  return api<Paginated<LeaveRequest>>(`/api/v1/hr/leave${q ? `?${q}` : ''}`);
}

export function createLeave(data: {
  employeeId: string;
  type?: LeaveType;
  startDate: string;
  endDate: string;
  days?: number;
  reason?: string;
}) {
  return api<LeaveRequest>('/api/v1/hr/leave', { method: 'POST', body: data });
}

export function approveLeave(id: string) {
  return api<LeaveRequest>(`/api/v1/hr/leave/${id}/approve`, { method: 'POST' });
}

export function rejectLeave(id: string, reason?: string) {
  return api<LeaveRequest>(`/api/v1/hr/leave/${id}/reject`, { method: 'POST', body: { reason } });
}

export function cancelLeave(id: string) {
  return api<LeaveRequest>(`/api/v1/hr/leave/${id}/cancel`, { method: 'POST' });
}

export function listLeaveBalances(params?: { employeeId?: string; year?: string }) {
  const q = qs(params);
  return api<LeaveBalance[]>(`/api/v1/hr/leave/balances${q ? `?${q}` : ''}`);
}

export function setLeaveBalance(data: {
  employeeId: string;
  year: number;
  type?: LeaveType;
  entitlement: number;
  used?: number;
}) {
  return api<LeaveBalance>('/api/v1/hr/leave/balances', { method: 'POST', body: data });
}

// ---- Performance ----
export function listPerformance(params?: { employeeId?: string; status?: PerformanceStatus }) {
  const q = qs(params);
  return api<PerformanceReview[]>(`/api/v1/hr/performance${q ? `?${q}` : ''}`);
}

export function createPerformance(data: {
  employeeId: string;
  period: string;
  startDate?: string;
  endDate?: string;
  rating?: PerformanceRating;
  score?: number;
  achievements?: string;
  improvements?: string;
}) {
  return api<PerformanceReview>('/api/v1/hr/performance', { method: 'POST', body: data });
}

export function updatePerformance(id: string, data: Record<string, unknown>) {
  return api<PerformanceReview>(`/api/v1/hr/performance/${id}`, { method: 'PATCH', body: data });
}

export function submitPerformance(id: string) {
  return api<PerformanceReview>(`/api/v1/hr/performance/${id}/submit`, { method: 'POST' });
}

export function approvePerformance(id: string) {
  return api<PerformanceReview>(`/api/v1/hr/performance/${id}/approve`, { method: 'POST' });
}

// ---- Recruitment ----
export function listJobs(params?: { status?: JobStatus; search?: string }) {
  const q = qs(params);
  return api<JobPosting[]>(`/api/v1/hr/jobs${q ? `?${q}` : ''}`);
}

export function getJob(id: string) {
  return api<JobPosting>(`/api/v1/hr/jobs/${id}`);
}

export function createJob(data: {
  title: string;
  department?: string;
  location?: string;
  type?: JobType;
  description?: string;
  requirements?: string;
  salaryMin?: number;
  salaryMax?: number;
  deadline?: string;
  status?: JobStatus;
}) {
  return api<JobPosting>('/api/v1/hr/jobs', { method: 'POST', body: data });
}

export function updateJob(id: string, data: Record<string, unknown>) {
  return api<JobPosting>(`/api/v1/hr/jobs/${id}`, { method: 'PATCH', body: data });
}

export function publishJob(id: string) {
  return api<JobPosting>(`/api/v1/hr/jobs/${id}/publish`, { method: 'POST' });
}

export function closeJob(id: string) {
  return api<JobPosting>(`/api/v1/hr/jobs/${id}/close`, { method: 'POST' });
}

export function listApplications(params?: { jobPostingId?: string; status?: ApplicationStatus }) {
  const q = qs(params);
  return api<JobApplication[]>(`/api/v1/hr/applications${q ? `?${q}` : ''}`);
}

export function createApplication(
  jobId: string,
  data: { applicantName: string; email: string; phone?: string; cvUrl?: string; coverLetter?: string },
) {
  return api<JobApplication>(`/api/v1/hr/jobs/${jobId}/applications`, { method: 'POST', body: data });
}

export function updateApplication(id: string, data: Record<string, unknown>) {
  return api<JobApplication>(`/api/v1/hr/applications/${id}`, { method: 'PATCH', body: data });
}

// ---- Payroll (HR namespace) ----
export function listPayrollRuns() {
  return api<PayrollRun[]>('/api/v1/hr/payroll');
}

export function getPayrollRun(id: string) {
  return api<PayrollRun>(`/api/v1/hr/payroll/${id}`);
}

export function createPayrollRun(data: { title: string; period: string; startDate?: string; endDate?: string }) {
  return api<PayrollRun>('/api/v1/hr/payroll', { method: 'POST', body: data });
}

export function updatePayrollRun(id: string, data: Record<string, unknown>) {
  return api<PayrollRun>(`/api/v1/hr/payroll/${id}`, { method: 'PATCH', body: data });
}

export function processPayrollRun(id: string) {
  return api<PayrollRun>(`/api/v1/hr/payroll/${id}/process`, { method: 'POST' });
}

export function payPayrollRun(id: string) {
  return api<PayrollRun>(`/api/v1/hr/payroll/${id}/pay`, { method: 'POST' });
}

export function cancelPayrollRun(id: string) {
  return api<PayrollRun>(`/api/v1/hr/payroll/${id}/cancel`, { method: 'POST' });
}

export function updatePayrollItem(
  runId: string,
  itemId: string,
  data: { basicPay?: number; allowances?: number; deductions?: number },
) {
  return api<PayrollItemRow>(`/api/v1/hr/payroll/${runId}/items/${itemId}`, { method: 'PATCH', body: data });
}