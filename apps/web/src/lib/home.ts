import { RoleKey } from '@university-erp/shared';

const ADMIN_ROLES: string[] = [
  RoleKey.SUPER_ADMIN,
  RoleKey.INSTITUTION_ADMIN,
  RoleKey.REGISTRAR,
  RoleKey.FINANCE_OFFICER,
  RoleKey.HR_OFFICER,
  RoleKey.FACULTY_DEAN,
  RoleKey.DEPARTMENT_HEAD,
];

/** Landing route shown right after signing in. */
export function homeForRole(roles: RoleKey[] | undefined): string {
  if (!roles || roles.length === 0) return '/access-required';
  // Administrators open on the Academic Dashboard; Finance lives under Operations.
  if (roles.includes(RoleKey.SUPER_ADMIN) || roles.includes(RoleKey.INSTITUTION_ADMIN)) return '/academics';
  if (roles.some((r) => ADMIN_ROLES.includes(r))) return '/dashboard';
  if (roles.includes(RoleKey.LECTURER)) return '/lecturer';
  if (roles.includes(RoleKey.STUDENT)) return '/student';
  return '/dashboard';
}