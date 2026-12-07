import { SetMetadata } from '@nestjs/common';
import type { Role } from '@jobradar/shared';

export const ROLES_KEY = 'roles';

/** Restricts a controller or route to callers with one of the given roles. */
export const Roles = (...roles: Role[]): MethodDecorator & ClassDecorator =>
  SetMetadata(ROLES_KEY, roles);
