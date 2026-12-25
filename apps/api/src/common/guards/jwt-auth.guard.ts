import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { RoleKey } from '@university-erp/shared';
import { TokenService } from '../../auth/token.service';
import { AccessControlService } from '../../authorization/access-control.service';
import { RequestUser } from '../types/request-user.interface';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { PERMISSIONS_KEY } from '../decorators/permissions.decorator';
import { ALLOW_PASSWORD_CHANGE_KEY } from '../decorators/allow-password-change.decorator';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokenService: TokenService,
    private readonly accessControl: AccessControlService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<Request & { user: RequestUser }>();
    const token = this.extractToken(request);
    if (!token) {
      throw new UnauthorizedException('Missing authentication token');
    }

    const payload = this.tokenService.verifyAccess(token);
    if (payload.type !== 'access') {
      throw new UnauthorizedException('Invalid token type');
    }

    request.user = {
      id: payload.sub,
      email: payload.email,
      roles: payload.roles,
    };

    const allowedBeforeChange = this.reflector.getAllAndOverride<boolean>(ALLOW_PASSWORD_CHANGE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!allowedBeforeChange && (await this.accessControl.mustChangePassword(payload.sub))) {
      throw new ForbiddenException('Change your password before continuing');
    }

    // RBAC role check
    const requiredRoles = this.reflector.getAllAndOverride<RoleKey[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (requiredRoles?.length) {
      const userRoles =
        payload.roles ?? (await this.accessControl.effectiveRoles(payload.sub));
      const allowed = requiredRoles.some((role) => userRoles.includes(role));
      if (!allowed) throw new ForbiddenException('Insufficient role');
    }

    // Permission check
    const requiredPermissions = this.reflector.getAllAndOverride<RoleKey[]>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (requiredPermissions?.length) {
      const effective = await this.accessControl.effectivePermissions(payload.sub);
      const hasAll = requiredPermissions.every((p) => effective.includes(p as never));
      if (!hasAll) throw new ForbiddenException('Insufficient permissions');
    }

    return true;
  }

  private extractToken(request: Request): string | undefined {
    const [type, token] = request.headers.authorization?.split(' ') ?? [];
    return type === 'Bearer' ? token : undefined;
  }
}