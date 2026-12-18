import { Permission, ROLE_PERMISSIONS, RoleKey } from '@university-erp/shared';

const has = (role: keyof typeof ROLE_PERMISSIONS, p: string) => (ROLE_PERMISSIONS[role] as readonly string[]).includes(p);

describe('finance permissions', () => {
  it.each([RoleKey.SUPER_ADMIN, RoleKey.INSTITUTION_ADMIN, RoleKey.FINANCE_OFFICER])(
    '%s takes payments and approves expenses',
    (role) => {
      expect(has(role, Permission.RECORD_PAYMENTS)).toBe(true);
      expect(has(role, Permission.APPROVE_EXPENSES)).toBe(true);
      expect(has(role, Permission.REVERSE_PAYMENTS)).toBe(true);
      expect(has(role, Permission.MANAGE_CLEARANCE)).toBe(true);
    },
  );

  it.each([RoleKey.REGISTRAR, RoleKey.HR_OFFICER, RoleKey.LECTURER, RoleKey.STUDENT])(
    '%s has no finance powers',
    (role) => {
      expect(has(role, Permission.RECORD_PAYMENTS)).toBe(false);
      expect(has(role, Permission.APPROVE_EXPENSES)).toBe(false);
      expect(has(role, Permission.REVERSE_PAYMENTS)).toBe(false);
      expect(has(role, Permission.MANAGE_CLEARANCE)).toBe(false);
    },
  );
});
