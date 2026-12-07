import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '@jobradar/shared';
import { RolesGuard } from './roles.guard';
import { httpContext } from './test-context';

describe('RolesGuard', () => {
  let reflector: Reflector;
  let guard: RolesGuard;

  const requiring = (roles: Role[] | undefined) =>
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(roles);
  const asRole = (role?: Role) => httpContext({ user: role && { id: '1', email: 'a@b.co', role } });

  beforeEach(() => {
    reflector = new Reflector();
    guard = new RolesGuard(reflector);
  });

  it('allows routes without @Roles()', () => {
    requiring(undefined);
    expect(guard.canActivate(asRole(Role.User))).toBe(true);
  });

  it('allows a caller with a required role', () => {
    requiring([Role.Admin]);
    expect(guard.canActivate(asRole(Role.Admin))).toBe(true);
  });

  it('forbids a caller without the role', () => {
    requiring([Role.Admin]);
    expect(() => guard.canActivate(asRole(Role.User))).toThrow(ForbiddenException);
  });

  it('forbids when no user is attached', () => {
    requiring([Role.Admin]);
    expect(() => guard.canActivate(asRole())).toThrow(ForbiddenException);
  });
});
