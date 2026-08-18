import { api } from './api';

export type InvoiceStatus = 'DRAFT' | 'PENDING' | 'PARTIALLY_PAID' | 'PAID' | 'OVERDUE' | 'CANCELLED';
export type PaymentMethod = 'CARD' | 'BANK_TRANSFER' | 'MOBILE_MONEY' | 'CHEQUE' | 'SCHOLARSHIP';
export type FeeType = 'TUITION' | 'REGISTRATION' | 'ACCOMMODATION' | 'LIBRARY' | 'LAB' | 'SPORTS' | 'MEDICAL' | 'OTHER';
export type FeeApplyTo = 'ALL' | 'PROGRAM' | 'FACULTY' | 'DEPARTMENT' | 'CAMPUS' | 'YEAR_OF_STUDY';
export type DiscountType = 'PERCENTAGE' | 'FIXED';
export type ScholarshipType = 'MERIT' | 'NEED_BASED' | 'SPORTS' | 'SPECIAL' | 'GOVERNMENT' | 'OTHER';
export type ScholarshipStatus = 'ACTIVE' | 'INACTIVE' | 'EXPIRED';
export type ExpenseCategory = 'SALARY' | 'UTILITIES' | 'RENT' | 'SUPPLIES' | 'TRANSPORT' | 'MAINTENANCE' | 'MARKETING' | 'PROFESSIONAL_FEES' | 'OTHER';
export type ExpenseStatus = 'DRAFT' | 'APPROVED' | 'PAID' | 'REJECTED';
export type PayrollStatus = 'DRAFT' | 'PROCESSED' | 'PAID' | 'CANCELLED';

export interface FinanceStudent {
  id: string;
  studentId: string;
  user: { id: string; firstName: string; lastName: string; email: string };
}

export interface Payment {
  id: string;
  invoiceId: string;
  amount: number;
  method: PaymentMethod;
  ref: string | null;
  paidAt: string;
}

export interface Invoice {
  id: string;
  studentProfileId: string;
  item: string;
  description: string | null;
  amount: number;
  paidAmount: number;
  feeType: FeeType | null;
  dueDate: string | null;
  status: InvoiceStatus;
  createdAt: string;
  studentProfile: FinanceStudent;
  payments?: Payment[];
}

export interface FeeStructure {
  id: string;
  code: string;
  name: string;
  description: string | null;
  type: FeeType;
  amount: number;
  frequency: string;
  applyTo: FeeApplyTo;
  yearOfStudy: number | null;
  active: boolean;
  program: { id: string; name: string } | null;
  faculty: { id: string; name: string } | null;
  department: { id: string; name: string } | null;
  campus: { id: string; name: string } | null;
  _count?: { tuitions?: number };
}

export interface Tuition {
  id: string;
  studentProfileId: string;
  item: string;
  description: string | null;
  amount: number;
  discountAmount: number;
  scholarshipAmount: number;
  netAmount: number;
  paidAmount: number;
  status: InvoiceStatus;
  dueDate: string | null;
  createdAt: string;
  semester: { id: string; name: string } | null;
  studentProfile: FinanceStudent;
  invoice: Invoice | null;
}

export interface Scholarship {
  id: string;
  code: string;
  name: string;
  type: ScholarshipType;
  description: string | null;
  amount: number;
  status: ScholarshipStatus;
  expiresAt: string | null;
  _count?: { awards?: number };
}

export interface StudentAward {
  id: string;
  amount: number;
  status: ScholarshipStatus;
  awardedAt: string;
  expiresAt: string | null;
  studentProfile: FinanceStudent;
  scholarship: { id: string; name: string; code: string; type: ScholarshipType };
}

export interface Discount {
  id: string;
  code: string;
  name: string;
  description: string | null;
  type: DiscountType;
  value: number;
  applyTo: FeeApplyTo;
  active: boolean;
  program: { id: string; name: string } | null;
  faculty: { id: string; name: string } | null;
  department: { id: string; name: string } | null;
  campus: { id: string; name: string } | null;
}

export interface Expense {
  id: string;
  category: ExpenseCategory;
  description: string;
  amount: number;
  vendor: string | null;
  reference: string | null;
  paidAt: string | null;
  status: ExpenseStatus;
  createdAt: string;
}

export interface Employee {
  id: string;
  employeeId: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  designation: string | null;
  department: string | null;
  baseSalary: number;
  bankName: string | null;
  bankAccount: string | null;
  active: boolean;
  campus: { id: string; name: string } | null;
}

export interface PayrollItemRow {
  id: string;
  employeeId: string;
  basicPay: number;
  allowances: number;
  deductions: number;
  netPay: number;
  status: 'PENDING' | 'PAID';
  employee: Employee;
}

export interface PayrollRun {
  id: string;
  title: string;
  period: string;
  totalGross: number;
  totalDeductions: number;
  totalNet: number;
  status: PayrollStatus;
  processedAt: string | null;
  paidAt: string | null;
  createdAt: string;
  _count?: { items?: number };
  items?: PayrollItemRow[];
}

export interface Paginated<T> {
  data: T[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

export interface FinanceSummary {
  totalBilled: number;
  totalCollected: number;
  totalOutstanding: number;
  totalInvoices: number;
  overdueCount: number;
  paidCount: number;
  pendingCount: number;
  partialCount: number;
  recentPayments: (Payment & { invoice: Invoice })[];
}

export interface FinancialReports {
  summary: FinanceSummary;
  revenue: { totalBilled: number; rows: { feeType: FeeType; billed: number; collected: number; outstanding: number }[] };
  expenses: { budgeted: number; paid: number; rows: { category: ExpenseCategory; budgeted: number; paid: number; pending: number }[] };
  payroll: {
    totalRuns: number;
    paidRuns: number;
    totalGross: number;
    totalDeductions: number;
    totalNet: number;
    paidNet: number;
  };
  tuition: {
    billed: number;
    discounts: number;
    scholarships: number;
    net: number;
    collected: number;
  };
  activeDiscounts: number;
  activeScholarships: number;
  netIncome: number;
}

// ---- Dashboard / Invoices ----
export function financeSummary() {
  return api<FinanceSummary>('/api/v1/finance/summary');
}

export function listInvoices(params?: {
  page?: number;
  limit?: number;
  search?: string;
  status?: InvoiceStatus;
  feeType?: FeeType;
  studentProfileId?: string;
}) {
  const q = new URLSearchParams(
    Object.entries(params ?? {}).filter(([, v]) => v !== undefined && v !== '') as [string, string][],
  ).toString();
  return api<Paginated<Invoice>>(`/api/v1/finance/invoices${q ? `?${q}` : ''}`);
}

export function createInvoice(data: {
  studentProfileId: string;
  item: string;
  description?: string;
  amount: number;
  feeType?: FeeType;
  dueDate?: string;
}) {
  return api<Invoice>('/api/v1/finance/invoices', { method: 'POST', body: data });
}

export function updateInvoice(id: string, data: Record<string, unknown>) {
  return api<Invoice>(`/api/v1/finance/invoices/${id}`, { method: 'PATCH', body: data });
}

export function recordPayment(id: string, data: { amount: number; method?: PaymentMethod; ref?: string }) {
  return api<Invoice>(`/api/v1/finance/invoices/${id}/payments`, { method: 'POST', body: data });
}

export function cancelInvoice(id: string) {
  return api<Invoice>(`/api/v1/finance/invoices/${id}/cancel`, { method: 'POST' });
}

export function listPayments(params?: { page?: number; limit?: number; method?: string; search?: string }) {
  const q = new URLSearchParams(
    Object.entries(params ?? {}).filter(([, v]) => v !== undefined && v !== '') as [string, string][],
  ).toString();
  return api<Paginated<Payment & { invoice: Invoice }>>(`/api/v1/finance/payments${q ? `?${q}` : ''}`);
}

// ---- Fee structures ----
export function listFeeStructures(params?: { type?: string; active?: string; search?: string }) {
  const q = new URLSearchParams(
    Object.entries(params ?? {}).filter(([, v]) => v !== undefined && v !== '') as [string, string][],
  ).toString();
  return api<FeeStructure[]>(`/api/v1/finance/fee-structures${q ? `?${q}` : ''}`);
}

export function createFeeStructure(data: {
  code: string;
  name: string;
  description?: string;
  type?: FeeType;
  amount: number;
  frequency?: string;
  applyTo?: FeeApplyTo;
  programId?: string;
  facultyId?: string;
  departmentId?: string;
  campusId?: string;
  yearOfStudy?: number;
}) {
  return api<FeeStructure>('/api/v1/finance/fee-structures', { method: 'POST', body: data });
}

export function updateFeeStructure(id: string, data: Record<string, unknown>) {
  return api<FeeStructure>(`/api/v1/finance/fee-structures/${id}`, { method: 'PATCH', body: data });
}

// ---- Tuition ----
export function listTuitions(params?: { page?: number; limit?: number; search?: string; status?: string; semesterId?: string }) {
  const q = new URLSearchParams(
    Object.entries(params ?? {}).filter(([, v]) => v !== undefined && v !== '') as [string, string][],
  ).toString();
  return api<Paginated<Tuition>>(`/api/v1/finance/tuitions${q ? `?${q}` : ''}`);
}

export function createTuition(data: {
  studentProfileId: string;
  item: string;
  description?: string;
  amount: number;
  semesterId?: string;
  feeStructureId?: string;
  scholarshipId?: string;
  discountId?: string;
  dueDate?: string;
  generateInvoice?: boolean;
}) {
  return api<Tuition>('/api/v1/finance/tuitions', { method: 'POST', body: data });
}

export function bulkBillSemester(data: { semesterId: string; programId?: string; dueDate?: string }) {
  return api<{ ok: boolean; billed: number; skipped: number; total: number }>('/api/v1/finance/tuitions/bulk-bill', { method: 'POST', body: data });
}

// ---- Scholarships & awards ----
export function listScholarships(params?: { type?: string; status?: string; search?: string }) {
  const q = new URLSearchParams(
    Object.entries(params ?? {}).filter(([, v]) => v !== undefined && v !== '') as [string, string][],
  ).toString();
  return api<Scholarship[]>(`/api/v1/finance/scholarships${q ? `?${q}` : ''}`);
}

export function createScholarship(data: {
  code: string;
  name: string;
  type?: ScholarshipType;
  description?: string;
  amount: number;
  expiresAt?: string;
}) {
  return api<Scholarship>('/api/v1/finance/scholarships', { method: 'POST', body: data });
}

export function updateScholarship(id: string, data: Record<string, unknown>) {
  return api<Scholarship>(`/api/v1/finance/scholarships/${id}`, { method: 'PATCH', body: data });
}

export function listAwards(params?: { scholarshipId?: string; studentProfileId?: string }) {
  const q = new URLSearchParams(
    Object.entries(params ?? {}).filter(([, v]) => v !== undefined && v !== '') as [string, string][],
  ).toString();
  return api<StudentAward[]>(`/api/v1/finance/awards${q ? `?${q}` : ''}`);
}

export function createAward(scholarshipId: string, data: { studentProfileId: string; amount?: number; expiresAt?: string }) {
  return api<StudentAward>(`/api/v1/finance/scholarships/${scholarshipId}/awards`, { method: 'POST', body: data });
}

// ---- Discounts ----
export function listDiscounts(params?: { type?: string; active?: string; search?: string }) {
  const q = new URLSearchParams(
    Object.entries(params ?? {}).filter(([, v]) => v !== undefined && v !== '') as [string, string][],
  ).toString();
  return api<Discount[]>(`/api/v1/finance/discounts${q ? `?${q}` : ''}`);
}

export function createDiscount(data: {
  code: string;
  name: string;
  description?: string;
  type?: DiscountType;
  value: number;
  applyTo?: FeeApplyTo;
  programId?: string;
  facultyId?: string;
  campusId?: string;
}) {
  return api<Discount>('/api/v1/finance/discounts', { method: 'POST', body: data });
}

export function updateDiscount(id: string, data: Record<string, unknown>) {
  return api<Discount>(`/api/v1/finance/discounts/${id}`, { method: 'PATCH', body: data });
}

// ---- Expenses ----
export function listExpenses(params?: { category?: string; status?: string; page?: number; limit?: number }) {
  const q = new URLSearchParams(
    Object.entries(params ?? {}).filter(([, v]) => v !== undefined && v !== '') as [string, string][],
  ).toString();
  return api<Paginated<Expense>>(`/api/v1/finance/expenses${q ? `?${q}` : ''}`);
}

export function createExpense(data: {
  category?: ExpenseCategory;
  description: string;
  amount: number;
  vendor?: string;
  reference?: string;
  paidAt?: string;
}) {
  return api<Expense>('/api/v1/finance/expenses', { method: 'POST', body: data });
}

export function updateExpense(id: string, data: Record<string, unknown>) {
  return api<Expense>(`/api/v1/finance/expenses/${id}`, { method: 'PATCH', body: data });
}

// ---- Employees ----
export function listEmployees(params?: { search?: string; active?: string }) {
  const q = new URLSearchParams(
    Object.entries(params ?? {}).filter(([, v]) => v !== undefined && v !== '') as [string, string][],
  ).toString();
  return api<Employee[]>(`/api/v1/finance/employees${q ? `?${q}` : ''}`);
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
  baseSalary?: number;
  bankName?: string;
  bankAccount?: string;
}) {
  return api<Employee>('/api/v1/finance/employees', { method: 'POST', body: data });
}

export function updateEmployee(id: string, data: Record<string, unknown>) {
  return api<Employee>(`/api/v1/finance/employees/${id}`, { method: 'PATCH', body: data });
}

// ---- Payroll ----
export function listPayrollRuns() {
  return api<PayrollRun[]>('/api/v1/finance/payroll');
}

export function getPayrollRun(id: string) {
  return api<PayrollRun>(`/api/v1/finance/payroll/${id}`);
}

export function createPayrollRun(data: { title: string; period: string; startDate?: string; endDate?: string }) {
  return api<PayrollRun>('/api/v1/finance/payroll', { method: 'POST', body: data });
}

export function updatePayrollRun(id: string, data: Record<string, unknown>) {
  return api<PayrollRun>(`/api/v1/finance/payroll/${id}`, { method: 'PATCH', body: data });
}

export function processPayrollRun(id: string) {
  return api<PayrollRun>(`/api/v1/finance/payroll/${id}/process`, { method: 'POST' });
}

export function payPayrollRun(id: string) {
  return api<PayrollRun>(`/api/v1/finance/payroll/${id}/pay`, { method: 'POST' });
}

export function cancelPayrollRun(id: string) {
  return api<PayrollRun>(`/api/v1/finance/payroll/${id}/cancel`, { method: 'POST' });
}

export function updatePayrollItem(
  runId: string,
  itemId: string,
  data: { basicPay?: number; allowances?: number; deductions?: number },
) {
  return api<PayrollItemRow>(`/api/v1/finance/payroll/${runId}/items/${itemId}`, { method: 'PATCH', body: data });
}

// ---- Reports ----
export function financialReports() {
  return api<FinancialReports>('/api/v1/finance/reports');
}

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';
const ACCESS_KEY = 'erp_access';

export async function downloadPaymentReceipt(paymentId: string, fileName?: string) {
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem(ACCESS_KEY) : null;
  const res = await fetch(`${API_URL}/api/v1/finance/payments/${paymentId}/receipt`, {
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