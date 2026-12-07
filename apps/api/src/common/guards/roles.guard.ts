import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Role } from '@jobradar/shared';
import type { AuthenticatedRequest } from '../../auth/auth-user';
import { ROLES_KEY } from '../decorators/roles.decorator';

/** Global guard (runs after JwtAuthGuard): enforces @Roles() where present. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required?.length) return true;

    const { user } = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (user && required.includes(user.role)) return true;
    throw new ForbiddenException('You do not have permission to perform this action');
  }
}
