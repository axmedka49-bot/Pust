import { NotFoundException } from '@nestjs/common';
import { RoleKey } from '@university-erp/shared';
import { AccessControlService, studentsOf } from './access-control.service';

function build(roles: string[], departments: { id: string }[] = [], studentCount = 1) {
  const prisma = {
    user: { findUnique: jest.fn().mockResolvedValue({ id: 'u1', roles: roles.map((key) => ({ key })) }) },
    department: { findMany: jest.fn().mockResolvedValue(departments) },
    studentProfile: { count: jest.fn().mockResolvedValue(studentCount) },
  };
  return { prisma, service: new AccessControlService(prisma as never) };
}

describe('AccessControlService area scope', () => {
  it.each([RoleKey.SUPER_ADMIN, RoleKey.INSTITUTION_ADMIN, RoleKey.REGISTRAR])('%s is not limited', async (role) => {
    const { service } = build([role]);
    expect(await service.departmentScope('u1')).toBeNull();
  });

  it('does not limit roles that are not Dean or Head', async () => {
    const { service } = build([RoleKey.LECTURER]);
    expect(await service.departmentScope('u1')).toBeNull();
  });

  it('limits a Dean to the departments of their faculty', async () => {
    const { service, prisma } = build([RoleKey.FACULTY_DEAN], [{ id: 'd1' }, { id: 'd2' }]);
    expect(await service.departmentScope('u1')).toEqual(['d1', 'd2']);
    expect(prisma.department.findMany).toHaveBeenCalledWith({
      where: { OR: [{ faculty: { deanId: 'u1' } }] },
      select: { id: true },
    });
  });

  it('limits a Head of Department to the departments they head', async () => {
    const { service, prisma } = build([RoleKey.DEPARTMENT_HEAD], [{ id: 'd1' }]);
    expect(await service.departmentScope('u1')).toEqual(['d1']);
    expect(prisma.department.findMany).toHaveBeenCalledWith({ where: { OR: [{ headId: 'u1' }] }, select: { id: true } });
  });

  it('does not widen a Dean by a headship held elsewhere', async () => {
    const { service, prisma } = build([RoleKey.FACULTY_DEAN], [{ id: 'd1' }]);
    await service.departmentScope('u1');
    const where = JSON.stringify(prisma.department.findMany.mock.calls[0][0].where);
    expect(where).not.toContain('headId');
  });

  it('gives an unassigned Dean an empty scope, not full access', async () => {
    const { service } = build([RoleKey.FACULTY_DEAN], []);
    expect(await service.departmentScope('u1')).toEqual([]);
  });

  it('a Dean who is also Registrar is not limited', async () => {
    const { service } = build([RoleKey.FACULTY_DEAN, RoleKey.REGISTRAR]);
    expect(await service.departmentScope('u1')).toBeNull();
  });

  it('studentsOf builds a department filter, or none', () => {
    expect(studentsOf(null)).toEqual({});
    expect(studentsOf(['d1'])).toEqual({ academicProgram: { departmentId: { in: ['d1'] } } });
  });

  it('assertStudent hides a student outside the area', async () => {
    const { service } = build([RoleKey.FACULTY_DEAN], [{ id: 'd1' }], 0);
    await expect(service.assertStudent('u1', 's1')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('assertStudent passes for a student inside the area', async () => {
    const { service } = build([RoleKey.DEPARTMENT_HEAD], [{ id: 'd1' }], 1);
    await expect(service.assertStudent('u1', 's1')).resolves.toBeUndefined();
  });
});
