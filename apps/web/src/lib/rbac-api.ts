import { api } from './api';
import { PermissionKey, RoleKey, ROLE_PERMISSIONS } from '@university-erp/shared';

export interface RbacRole {
  id: string;
  key: string;
  name: string;
  description: string | null;
  system: boolean;
  permissions: { id: string; key: string; name: string; category: string | null }[];
  _count?: { users: number };
}

export interface RbacUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  status: string;
  emailVerified: boolean;
  lastLoginAt: string | null;
  roles: string[];
  campus?: { id: string; name: string } | null;
}

export interface PermissionMeta {
  key: string;
  name: string;
  category: string;
}

/** All permission keys grouped by category, derived from the shared matrix. */
export function permissionCatalog(): { category: string; permissions: PermissionMeta[] }[] {
  const seen = new Map<string, PermissionMeta>();
  for (const keys of Object.values(ROLE_PERMISSIONS)) {
    for (const key of keys) {
      if (!seen.has(key)) {
        const category = key.split('.')[0];
        seen.set(key, {
          key,
          name: key
            .split('.')
            .pop()!
            .replace(/_/g, ' ')
            .replace(/\b\w/g, (c) => c.toUpperCase()),
          category: CATEGORY_LABELS[category] ?? category,
        });
      }
    }
  }
  const groups = new Map<string, PermissionMeta[]>();
  for (const p of seen.values()) {
    const list = groups.get(p.category) ?? [];
    list.push(p);
    groups.set(p.category, list);
  }
  return Array.from(groups.entries()).map(([category, permissions]) => ({
    category,
    permissions,
  }));
}

const CATEGORY_LABELS: Record<string, string> = {
  system: 'System',
  academic: 'Academic',
  student: 'Student Records',
  finance: 'Finance',
  hr: 'Human Resources',
  timetable: 'Timetable',
  attendance: 'Attendance',
  exams: 'Examinations',
  assignments: 'Assignments',
  results: 'Results',
  reports: 'Reports & Analytics',
  self: 'Self Service',
};

export function listRoles() {
  return api<RbacRole[]>('/api/v1/roles');
}

export function listUsers(params?: { search?: string; role?: string; page?: number; limit?: number; excludeStudents?: boolean }) {
  const q = new URLSearchParams();
  if (params?.search) q.set('search', params.search);
  if (params?.role) q.set('role', params.role);
  if (params?.page) q.set('page', String(params.page));
  q.set('limit', String(params?.limit ?? 100));
  if (params?.excludeStudents) q.set('excludeStudents', 'true');
  return api<{ data: RbacUser[]; meta: { page: number; limit: number; total: number; totalPages: number } }>(
    `/api/v1/users?${q.toString()}`,
  );
}

export function assignUserRoles(userId: string, roleKeys: RoleKey[]) {
  return api<RbacUser>(`/api/v1/users/${userId}/roles`, {
    method: 'POST',
    body: { roleKeys },
  });
}

export function createUser(data: {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  status?: string;
  roleKeys?: string[];
  campusId?: string;
}) {
  return api<RbacUser>('/api/v1/users', { method: 'POST', body: data });
}

export function resetUserPassword(userId: string, newPassword: string) {
  return api<{ reset: boolean }>(`/api/v1/users/${userId}/reset-password`, { method: 'POST', body: { newPassword } });
}

export function updateUser(
  userId: string,
  data: { firstName?: string; lastName?: string; status?: string; campusId?: string },
) {
  return api<RbacUser>(`/api/v1/users/${userId}`, { method: 'PATCH', body: data });
}

export function createRole(data: { key: string; name: string; description?: string }) {
  return api<RbacRole>('/api/v1/roles', { method: 'POST', body: data });
}

export function updateRole(id: string, data: { name?: string; description?: string }) {
  return api<RbacRole>(`/api/v1/roles/${id}`, { method: 'PATCH', body: data });
}

export function assignRolePermissions(id: string, permissionKeys: PermissionKey[]) {
  return api<RbacRole>(`/api/v1/roles/${id}/permissions`, {
    method: 'POST',
    body: { permissionKeys },
  });
}
