import { RoleKey } from './roles';

/** Shared set of permission keys used across the platform. */
export const Permission = {
  // System / Super admin
  MANAGE_CAMPUSES: 'system.campuses.manage',
  MANAGE_USERS: 'system.users.manage',
  MANAGE_ROLES: 'system.roles.manage',
  MANAGE_PERMISSIONS: 'system.permissions.manage',
  VIEW_AUDIT_LOGS: 'system.audit.view',
  VIEW_ANALYTICS: 'system.analytics.view',
  MANAGE_SYSTEM_SETTINGS: 'system.settings.manage',

  // Academic
  MANAGE_ACADEMIC: 'academic.manage',
  MANAGE_ADMISSIONS: 'academic.admissions.manage',
  VIEW_STUDENT_RECORDS: 'student.records.view',
  MANAGE_STUDENT_RECORDS: 'student.records.manage',

  // Finance
  MANAGE_FINANCE: 'finance.manage',
  MANAGE_PAYROLL: 'finance.payroll.manage',
  /** Taking payments and cancelling invoices: the cashier's work. */
  RECORD_PAYMENTS: 'finance.payments.record',
  /** Undoing a payment and refunding student credit. */
  REVERSE_PAYMENTS: 'finance.payments.reverse',
  /** Setting clearance rules and granting exemptions, sponsorships and holds. */
  MANAGE_CLEARANCE: 'finance.clearance.manage',
  /** Approving, paying and rejecting expenses. */
  APPROVE_EXPENSES: 'finance.expenses.approve',

  // HR
  MANAGE_HR: 'hr.manage',

  // Operations
  MANAGE_TIMETABLE: 'timetable.manage',
  MANAGE_ATTENDANCE: 'attendance.manage',
  VIEW_ATTENDANCE: 'attendance.view',
  MANAGE_EXAMS: 'exams.manage',
  MANAGE_ASSIGNMENTS: 'assignments.manage',
  MANAGE_RESULTS: 'results.manage',
  VIEW_RESULTS: 'results.view',
  APPROVE_RESULTS: 'results.approve',
  /** The examination office: assessment items, corrections, submitting and publishing for every course. */
  MANAGE_EXAM_OFFICE: 'exams.office.manage',

  // Reporting
  VIEW_REPORTS: 'reports.view',
  VIEW_ACADEMIC_REPORTS: 'reports.academic.view',
  VIEW_FINANCE_REPORTS: 'reports.finance.view',
  VIEW_HR_REPORTS: 'reports.hr.view',

  // Self service
  VIEW_OWN_RECORDS: 'self.view',
} as const;

export type PermissionKey = (typeof Permission)[keyof typeof Permission];

const AREA_PERMISSIONS: readonly PermissionKey[] = [
  Permission.VIEW_STUDENT_RECORDS,
  Permission.VIEW_RESULTS,
  Permission.APPROVE_RESULTS,
  Permission.VIEW_ACADEMIC_REPORTS,
];

/** Role -> permission matrix. Central permission matrix for RBAC. */
export const ROLE_PERMISSIONS: Record<RoleKey, readonly PermissionKey[]> = {
  [RoleKey.SUPER_ADMIN]: Object.values(Permission),

  [RoleKey.INSTITUTION_ADMIN]: [
    Permission.MANAGE_CAMPUSES,
    Permission.MANAGE_SYSTEM_SETTINGS,
    Permission.MANAGE_USERS,
    Permission.MANAGE_ROLES,
    Permission.VIEW_ANALYTICS,
    Permission.MANAGE_ACADEMIC,
    Permission.VIEW_STUDENT_RECORDS,
    Permission.MANAGE_STUDENT_RECORDS,
    Permission.MANAGE_TIMETABLE,
    Permission.MANAGE_EXAMS,
    Permission.MANAGE_RESULTS,
    Permission.VIEW_RESULTS,
    Permission.APPROVE_RESULTS,
    Permission.MANAGE_EXAM_OFFICE,
    Permission.MANAGE_ASSIGNMENTS,
    Permission.MANAGE_FINANCE,
    Permission.RECORD_PAYMENTS,
    Permission.REVERSE_PAYMENTS,
    Permission.MANAGE_CLEARANCE,
    Permission.APPROVE_EXPENSES,
    Permission.MANAGE_HR,
    Permission.MANAGE_PAYROLL,
    Permission.VIEW_AUDIT_LOGS,
    Permission.VIEW_REPORTS,
    Permission.VIEW_ACADEMIC_REPORTS,
    Permission.VIEW_FINANCE_REPORTS,
    Permission.VIEW_HR_REPORTS,
  ],

  [RoleKey.REGISTRAR]: [
    Permission.VIEW_STUDENT_RECORDS,
    Permission.MANAGE_ADMISSIONS,
    Permission.MANAGE_STUDENT_RECORDS,
    Permission.MANAGE_ACADEMIC,
    Permission.MANAGE_TIMETABLE,
    Permission.MANAGE_EXAMS,
    Permission.MANAGE_RESULTS,
    Permission.VIEW_RESULTS,
    Permission.APPROVE_RESULTS,
    Permission.MANAGE_EXAM_OFFICE,
    Permission.MANAGE_ASSIGNMENTS,
    Permission.VIEW_REPORTS,
    Permission.VIEW_ACADEMIC_REPORTS,
  ],

  [RoleKey.FINANCE_OFFICER]: [
    Permission.MANAGE_FINANCE,
    Permission.RECORD_PAYMENTS,
    Permission.REVERSE_PAYMENTS,
    Permission.MANAGE_CLEARANCE,
    Permission.APPROVE_EXPENSES,
    Permission.MANAGE_PAYROLL,
    Permission.VIEW_REPORTS,
    Permission.VIEW_FINANCE_REPORTS,
  ],

  [RoleKey.HR_OFFICER]: [
    Permission.MANAGE_HR,
    Permission.MANAGE_PAYROLL,
    Permission.VIEW_REPORTS,
    Permission.VIEW_HR_REPORTS,
  ],

  [RoleKey.LECTURER]: [
    Permission.VIEW_ATTENDANCE,
    Permission.MANAGE_ATTENDANCE,
    Permission.MANAGE_ASSIGNMENTS,
    Permission.MANAGE_EXAMS,
    Permission.MANAGE_RESULTS,
  ],

  // Students are self-service only. The other record permissions open
  // "any student by id" staff routes, so never grant them to this role.
  [RoleKey.STUDENT]: [Permission.VIEW_OWN_RECORDS],

  // Deans and Heads of Department see and approve, for their own faculty or department only.
  // Setting up and editing stays with the registrar.
  // The examination office works on every course: it prepares, corrects, submits, approves and
  // publishes results, but does not set up academic structure.
  [RoleKey.EXAMINATION_OFFICER]: [
    Permission.VIEW_STUDENT_RECORDS,
    Permission.VIEW_RESULTS,
    Permission.MANAGE_EXAMS,
    Permission.MANAGE_RESULTS,
    Permission.APPROVE_RESULTS,
    Permission.MANAGE_EXAM_OFFICE,
    Permission.VIEW_ACADEMIC_REPORTS,
  ],

  [RoleKey.FACULTY_DEAN]: AREA_PERMISSIONS,
  [RoleKey.DEPARTMENT_HEAD]: AREA_PERMISSIONS,
};
