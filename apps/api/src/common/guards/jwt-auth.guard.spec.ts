import { UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { AuthenticatedRequest } from '../../auth/auth-user';
import { JwtAuthGuard } from './jwt-auth.guard';
import { httpContext } from './test-context';

const SECRET = 'unit-test-secret-that-is-at-least-32-chars';
const payload = { sub: '6750f1c2e4b0a1b2c3d4e5f6', email: 'dev@example.com', role: 'user' };

describe('JwtAuthGuard', () => {
  const jwt = new JwtService({ secret: SECRET, verifyOptions: { algorithms: ['HS256'] } });
  let reflector: Reflector;
  let guard: JwtAuthGuard;

  const requestWith = (authorization?: string): AuthenticatedRequest =>
    ({ headers: { authorization } }) as AuthenticatedRequest;

  beforeEach(() => {
    reflector = new Reflector();
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);
    guard = new JwtAuthGuard(reflector, jwt);
  });

  it('lets @Public() routes through without a token', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(true);
    await expect(guard.canActivate(httpContext(requestWith()))).resolves.toBe(true);
  });

  it('accepts a valid token and attaches the user', async () => {
    const req = requestWith(`Bearer ${await jwt.signAsync(payload)}`);
    await expect(guard.canActivate(httpContext(req))).resolves.toBe(true);
    expect(req.user).toEqual({ id: payload.sub, email: payload.email, role: 'user' });
  });

  it.each([
    ['no header', undefined],
    ['wrong scheme', 'Basic dXNlcjpwYXNz'],
    ['empty bearer', 'Bearer '],
  ])('rejects %s', async (_case, header) => {
    await expect(guard.canActivate(httpContext(requestWith(header)))).rejects.toThrow(
      new UnauthorizedException('Missing bearer token'),
    );
  });

  it('rejects a token signed with another secret', async () => {
    const forged = await new JwtService({ secret: 'x'.repeat(40) }).signAsync(payload);
    await expect(
      guard.canActivate(httpContext(requestWith(`Bearer ${forged}`))),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects an expired token', async () => {
    const expired = await jwt.signAsync({ ...payload, exp: Math.floor(Date.now() / 1000) - 10 });
    await expect(guard.canActivate(httpContext(requestWith(`Bearer ${expired}`)))).rejects.toThrow(
      new UnauthorizedException('Invalid or expired token'),
    );
  });

  it('rejects a validly signed token with an unexpected payload', async () => {
    const odd = await jwt.signAsync({ sub: payload.sub, email: payload.email, role: 'superuser' });
    await expect(
      guard.canActivate(httpContext(requestWith(`Bearer ${odd}`))),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
