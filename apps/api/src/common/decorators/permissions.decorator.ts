import { SetMetadata } from '@nestjs/common';
import { PermissionKey } from '@university-erp/shared';

export const PERMISSIONS_KEY = 'permissions';

/**
 * Restricts a route to callers holding ALL of the given permissions.
 * Composed with RBAC roles; both must pass.
 */
export const Permissions = (...permissions: PermissionKey[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);