import { Permission, ROLE_PERMISSIONS, RoleKey } from '@university-erp/shared';

const has = (role: keyof typeof ROLE_PERMISSIONS, p: string) => (ROLE_PERMISSIONS[role] as readonly string[]).includes(p);

describe('role permissions for results', () => {
  it.each([RoleKey.SUPER_ADMIN, RoleKey.INSTITUTION_ADMIN, RoleKey.REGISTRAR, RoleKey.EXAMINATION_OFFICER])(
    '%s can work in the examination office',
    (role) => expect(has(role, Permission.MANAGE_EXAM_OFFICE)).toBe(true),
  );

  it.each([RoleKey.LECTURER, RoleKey.FACULTY_DEAN, RoleKey.DEPARTMENT_HEAD, RoleKey.STUDENT])(
    '%s cannot edit or publish results for every course',
    (role) => expect(has(role, Permission.MANAGE_EXAM_OFFICE)).toBe(false),
  );

  it('the examination officer does not get academic setup or student record editing', () => {
    expect(has(RoleKey.EXAMINATION_OFFICER, Permission.MANAGE_ACADEMIC)).toBe(false);
    expect(has(RoleKey.EXAMINATION_OFFICER, Permission.MANAGE_STUDENT_RECORDS)).toBe(false);
  });

  it('Deans and Heads can approve but not edit', () => {
    for (const role of [RoleKey.FACULTY_DEAN, RoleKey.DEPARTMENT_HEAD]) {
      expect(has(role, Permission.APPROVE_RESULTS)).toBe(true);
      expect(has(role, Permission.MANAGE_EXAMS)).toBe(false);
      expect(has(role, Permission.MANAGE_RESULTS)).toBe(false);
    }
  });
});
