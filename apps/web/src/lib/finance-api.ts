import { api } from './api';

export type InvoiceStatus = 'DRAFT' | 'PENDING' | 'PARTIALLY_PAID' | 'PAID' | 'OVERDUE' | 'CANCELLED';
export type PaymentMethod = 'CASH' | 'CARD' | 'BANK_TRANSFER' | 'MOBILE_MONEY' | 'CHEQUE' | 'SCHOLARSHIP' | 'STUDENT_CREDIT';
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
  receiptNumber: string;
  invoiceId: string;
  /** Applied to the invoice. Negative on a reversal. */
  amount: number;
  /** Received above the balance and kept as student credit. */
  excess: number;
  method: PaymentMethod;
  ref: string | null;
  paidAt: string;
  recorder?: { firstName: string; lastName: string } | null;
  reversalOfId?: string | null;
  reversalReason?: string | null;
  reversal?: { receiptNumber: string } | null;
  reversalOf?: { receiptNumber: string } | null;
}

export interface CreditEntry {
  id: string;
  amount: number;
  reason: string;
  createdAt: string;
}

export interface Invoice {
  id: string;
  number: string;
  studentProfileId: string;
  item: string;
  description: string | null;
  amount: number;
  discountAmount: number;
  scholarshipAmount: number;
  paidAmount: number;
  feeType: FeeType | null;
  semester?: { name: string } | null;
  dueDate: string | null;
  status: InvoiceStatus;
  createdAt: string;
  studentProfile: FinanceStudent;
  payments?: Payment[];
  installments?: { seq: number; amount: number; dueDate: string }[];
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
  semesterNumber: number | null;
  studentType: 'ALL' | 'NEW' | 'CONTINUING';
  programId?: string | null;
  facultyId?: string | null;
  departmentId?: string | null;
  academicYearId?: string | null;
  batchId?: string | null;
  academicYear?: { id: string; name: string } | null;
  batch?: { id: string; name: string } | null;
  active: boolean;
  program: { id: string; name: string } | null;
  faculty: { id: string; name: string } | null;
  department: { id: string; name: string } | null;
  campus: { id: string; name: string } | null;
  _count?: { invoices?: number };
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
  billing: {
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
  programId?: string;
  batchId?: string;
  semesterId?: string;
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
  semesterId?: string;
  discountId?: string;
  scholarshipId?: string;
  installments?: number;
  intervalMonths?: number;
}) {
  return api<Invoice>('/api/v1/finance/invoices', { method: 'POST', body: data });
}

export function setInvoiceInstallments(id: string, data: { installments: number; firstDueDate: string; intervalMonths?: number }) {
  return api<Invoice>(`/api/v1/finance/invoices/${id}/installments`, { method: 'POST', body: data });
}

export interface FinanceSettings {
  autoBillOnRegistration: boolean;
  defaultInstallments: number;
  dueDaysAfterRegistration: number;
  cancelOnWithdrawal: boolean;
  rebillOnProgramChange: boolean;
}
export const financeSettings = () => api<FinanceSettings>('/api/v1/finance/settings');
export const updateFinanceSettings = (data: Partial<FinanceSettings>) => api<FinanceSettings>('/api/v1/finance/settings', { method: 'PATCH', body: data });

export interface WithdrawalInvoice {
  id: string; number: string; item: string; semester: string | null; amount: number; paidAmount: number;
  withdrawnAt: string | null; studentId: string; name: string;
}
export const withdrawalReview = () => api<WithdrawalInvoice[]>('/api/v1/finance/withdrawals');
export const refundInvoice = (id: string, data: { refundPercent: number; reason: string }) =>
  api<{ credit: number; kept: number }>(`/api/v1/finance/invoices/${id}/refund`, { method: 'POST', body: data });

export function recordPayment(id: string, data: { amount: number; method?: PaymentMethod; ref?: string }) {
  return api<Invoice>(`/api/v1/finance/invoices/${id}/payments`, { method: 'POST', body: data });
}

export function applyCredit(invoiceId: string, amount?: number) {
  return api<Invoice>(`/api/v1/finance/invoices/${invoiceId}/apply-credit`, { method: 'POST', body: amount ? { amount } : {} });
}

export function reversePayment(paymentId: string, reason: string) {
  return api<Payment>(`/api/v1/finance/payments/${paymentId}/reverse`, { method: 'POST', body: { reason } });
}

export function getStudentCredit(studentProfileId: string) {
  return api<{ balance: number; entries: CreditEntry[] }>(`/api/v1/finance/students/${studentProfileId}/credit`);
}

export function refundStudentCredit(studentProfileId: string, amount: number, reason: string) {
  return api<CreditEntry>(`/api/v1/finance/students/${studentProfileId}/credit/refund`, { method: 'POST', body: { amount, reason } });
}

export function cancelInvoice(id: string) {
  return api<Invoice>(`/api/v1/finance/invoices/${id}/cancel`, { method: 'POST' });
}

export function listPayments(params?: { page?: number; limit?: number; method?: string; search?: string; programId?: string; batchId?: string; semesterId?: string }) {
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
  academicYearId?: string;
  semesterNumber?: number;
  batchId?: string;
  studentType?: 'ALL' | 'NEW' | 'CONTINUING';
}) {
  return api<FeeStructure>('/api/v1/finance/fee-structures', { method: 'POST', body: data });
}

export function updateFeeStructure(id: string, data: Record<string, unknown>) {
  return api<FeeStructure>(`/api/v1/finance/fee-structures/${id}`, { method: 'PATCH', body: data });
}

// ---- Bulk billing ----
export function bulkBillSemester(data: { semesterId: string; programId?: string; batchId?: string; studentProfileIds?: string[]; dueDate?: string; installments?: number; intervalMonths?: number }) {
  return api<{ ok: boolean; billed: number; skipped: number; total: number }>('/api/v1/finance/invoices/bulk-bill', { method: 'POST', body: data });
}

export function previewBulkBill(p: { semesterId: string; programId?: string; batchId?: string }) {
  const q = new URLSearchParams(Object.entries(p).filter(([, v]) => v) as [string, string][]).toString();
  return api<import('./finance-bill-types').BillPreview>(`/api/v1/finance/invoices/bulk-bill/preview?${q}`);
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

export function setExpenseStatus(id: string, status: ExpenseStatus) {
  return api<Expense>(`/api/v1/finance/expenses/${id}/status`, { method: 'POST', body: { status } });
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
// ---- Financial clearance ----
export type ClearancePurpose = 'REGISTRATION' | 'EXAMINATION' | 'RESULTS' | 'ATTENDANCE' | 'GRADUATION';
export type ClearanceStatus = 'CLEARED' | 'PARTIALLY_CLEARED' | 'NOT_CLEARED' | 'EXEMPTED' | 'SPONSORED' | 'UNDER_REVIEW';
export type ClearanceExceptionKind = 'EXEMPTED' | 'SPONSORED' | 'UNDER_REVIEW';

export interface ClearancePolicy {
  purpose: ClearancePurpose;
  required: boolean;
  allowedBalance: number;
  overdueOnly: boolean;
  /** Share of fees (0-100) that must be paid; see the rule text for each purpose. */
  minPaidPercent: number;
}

export interface ClearanceRow {
  id: string;
  studentId: string;
  name: string;
  program: string | null;
  batch: string | null;
  status: ClearanceStatus;
  balance: number;
  billed: number;
  paid: number;
  blocked: boolean;
  note?: string;
}

export interface ClearanceException {
  id: string;
  kind: ClearanceExceptionKind;
  sponsorName: string | null;
  reason: string;
  purposes: ClearancePurpose[];
  validFrom: string;
  validUntil: string | null;
  revokedAt: string | null;
  createdAt: string;
  studentProfile: { studentId: string; user: { firstName: string; lastName: string } };
}

export function clearancePolicies() {
  return api<ClearancePolicy[]>('/api/v1/finance/clearance/policies');
}

export function updateClearancePolicy(purpose: ClearancePurpose, data: Partial<Omit<ClearancePolicy, 'purpose'>>) {
  return api<ClearancePolicy>(`/api/v1/finance/clearance/policies/${purpose}`, { method: 'PATCH', body: data });
}

export function listClearance(params: { purpose: ClearancePurpose; search?: string; status?: string; programId?: string; batchId?: string; semesterId?: string; page?: number; limit?: number }) {
  const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== '') as [string, string][]).toString();
  return api<{ data: ClearanceRow[]; meta: { page: number; total: number; totalPages: number; counts: Record<string, number> } }>(
    `/api/v1/finance/clearance/students?${q}`,
  );
}

export function listClearanceExceptions(active = false) {
  return api<ClearanceException[]>(`/api/v1/finance/clearance/exceptions${active ? '?active=true' : ''}`);
}

export function createClearanceException(data: {
  studentProfileId: string;
  kind: ClearanceExceptionKind;
  sponsorName?: string;
  reason: string;
  purposes?: ClearancePurpose[];
  validUntil?: string;
}) {
  return api<ClearanceException>('/api/v1/finance/clearance/exceptions', { method: 'POST', body: data });
}

export function revokeClearanceException(id: string) {
  return api<ClearanceException>(`/api/v1/finance/clearance/exceptions/${id}/revoke`, { method: 'POST' });
}

// ---- Reports ----
export type CollectionGroup = 'day' | 'cashier' | 'method' | 'program' | 'batch' | 'semester';
interface ReportWho { programId?: string; batchId?: string; semesterId?: string }
const qs = (o: object) => {
  const q = new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== '') as [string, string][]).toString();
  return q ? `?${q}` : '';
};

export interface OutstandingRow {
  id: string; studentId: string; name: string; program: string | null; batch: string | null;
  billed: number; paid: number; balance: number; overdue: number; oldestDue: string | null; openInvoices: number;
}
export function outstandingReport(p: ReportWho & { overdueOnly?: boolean; search?: string }) {
  return api<{ data: OutstandingRow[]; totals: { students: number; balance: number; overdue: number } }>(
    `/api/v1/finance/report/outstanding${qs({ ...p, overdueOnly: p.overdueOnly ? 'true' : undefined })}`,
  );
}

export interface CollectionRow { label: string; count: number; received: number; reversed: number; net: number }
export function collectionsReport(p: ReportWho & { groupBy: CollectionGroup; from?: string; to?: string }) {
  return api<{ groupBy: CollectionGroup; data: CollectionRow[]; totals: { payments: number; received: number; reversed: number; net: number } }>(
    `/api/v1/finance/report/collections${qs(p)}`,
  );
}

interface AidWho { studentProfileId: string; studentId: string; name: string; program: string | null; batch: string | null }
export function aidReport(p: ReportWho) {
  return api<{
    scholarships: (AidWho & { scholarship: string; amount: number; expiresAt: string | null })[];
    sponsored: (AidWho & { kind: ClearanceExceptionKind; sponsor: string | null; reason: string; validUntil: string | null })[];
    discounts: (AidWho & { amount: number })[];
  }>(`/api/v1/finance/report/aid${qs(p)}`);
}

export interface StatementEntry { date: string; type: 'INVOICE' | 'PAYMENT' | 'REVERSAL'; reference: string; description: string; charge: number; payment: number; balance: number }
export function studentStatement(studentProfileId: string) {
  return api<{
    student: { id: string; studentId: string; name: string; program: string | null; batch: string | null };
    ledger: StatementEntry[];
    totals: { billed: number; paid: number; balance: number; credit: number };
  }>(`/api/v1/finance/report/statement/${studentProfileId}`);
}
