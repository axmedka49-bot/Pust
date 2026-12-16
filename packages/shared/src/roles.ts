/**
 * Core domain enums, roles, permissions and shared DTO types
 * consumed by both the NestJS API and the Next.js web app.
 */

export const RoleKey = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  INSTITUTION_ADMIN: 'INSTITUTION_ADMIN',
  REGISTRAR: 'REGISTRAR',
  FINANCE_OFFICER: 'FINANCE_OFFICER',
  HR_OFFICER: 'HR_OFFICER',
  LECTURER: 'LECTURER',
  STUDENT: 'STUDENT',
  FACULTY_DEAN: 'FACULTY_DEAN',
  DEPARTMENT_HEAD: 'DEPARTMENT_HEAD',
  EXAMINATION_OFFICER: 'EXAMINATION_OFFICER',
} as const;

export type RoleKey = (typeof RoleKey)[keyof typeof RoleKey];