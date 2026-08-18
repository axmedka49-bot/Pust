import { Injectable } from '@nestjs/common';
import { Permission, PermissionKey, RoleKey } from '@university-erp/shared';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AccessControlService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Resolves the effective set of permission keys a user holds by
   * unioning the permissions granted through all of their roles.
   * Always reconciles against the DB so grant/revokes take effect immediately.
   */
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

  async effectiveRoles(userId: string): Promise<string[]> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { roles: true },
    });
    return user ? user.roles.map((r) => r.key) : [];
  }
}