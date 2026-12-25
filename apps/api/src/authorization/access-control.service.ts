import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Permission, PermissionKey, RoleKey } from '@university-erp/shared';
import { PrismaService } from '../prisma/prisma.service';

export function studentsOf(departments: string[] | null): Prisma.StudentProfileWhereInput {
  return departments ? { academicProgram: { departmentId: { in: departments } } } : {};
}

@Injectable()
export class AccessControlService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Resolves the effective set of permission keys a user holds by
   * unioning the permissions granted through all of their roles.
   * Always reconciles against the DB so grant/revokes take effect immediately.
   */
  async mustChangePassword(userId: string): Promise<boolean> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { mustChangePassword: true } });
    return user?.mustChangePassword ?? false;
  }

  async effectivePermissions(userId: string): Promise<PermissionKey[]> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { roles: true },
    });

    if (!user) return [];

    // Super administrators hold full system access by default, independent of
    // the permission matrix, so the role can never be accidentally restricted.
    if (user.roles.some((r) => r.key === RoleKey.SUPER_ADMIN)) {
      return Object.values(Permission) as PermissionKey[];
    }

    const roles = await this.prisma.role.findMany({
      where: { key: { in: user.roles.map((r) => r.key) } },
      include: { permissions: true },
    });

    const set = new Set<PermissionKey>();
    for (const role of roles) {
      for (const permission of role.permissions) {
        set.add(permission.key as PermissionKey);
      }
    }
    return Array.from(set);
  }

  /**
   * The departments a Dean or Head of Department is limited to, or null when the user is not
   * limited. One who has not been assigned to a faculty or department gets an empty list.
   */
  async departmentScope(userId: string): Promise<string[] | null> {
    const roles = await this.effectiveRoles(userId);
    const everywhere: string[] = [RoleKey.SUPER_ADMIN, RoleKey.INSTITUTION_ADMIN, RoleKey.REGISTRAR];
    const isDean = roles.includes(RoleKey.FACULTY_DEAN);
    const isHead = roles.includes(RoleKey.DEPARTMENT_HEAD);
    if ((!isDean && !isHead) || roles.some((r) => everywhere.includes(r))) return null;
    // The scope follows the role: a Dean gets the faculty they are dean of, a Head the departments
    // they head. Being head of a department in another faculty does not widen a Dean's area.
    const areas: Prisma.DepartmentWhereInput[] = [];
    if (isDean) areas.push({ faculty: { deanId: userId } });
    if (isHead) areas.push({ headId: userId });
    const departments = await this.prisma.department.findMany({ where: { OR: areas }, select: { id: true } });
    return departments.map((d) => d.id);
  }

  /** Narrows a student query to the user's own area. */
  async studentScope(userId: string): Promise<Prisma.StudentProfileWhereInput> {
    return studentsOf(await this.departmentScope(userId));
  }

  /** Reports a student outside the user's area as not found. */
  async assertStudent(userId: string, studentProfileId: string) {
    const scope = await this.studentScope(userId);
    const found = await this.prisma.studentProfile.count({ where: { AND: [{ id: studentProfileId }, scope] } });
    if (!found) throw new NotFoundException('Student not found');
  }

  async effectiveRoles(userId: string): Promise<string[]> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { roles: true },
    });
    return user ? user.roles.map((r) => r.key) : [];
  }
}