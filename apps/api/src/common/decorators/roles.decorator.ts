import { SetMetadata } from '@nestjs/common';
import { RoleKey } from '@university-erp/shared';

export const ROLES_KEY = 'roles';
export const Roles = (...roles: RoleKey[]) => SetMetadata(ROLES_KEY, roles);