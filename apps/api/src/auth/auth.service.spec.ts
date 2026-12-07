import { ConflictException, UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@jobradar/shared';
import { Types } from 'mongoose';
import type { EnvironmentVariables } from '../config/env.validation';
import type { UserDocument } from '../users/user.schema';
import type { UsersService } from '../users/users.service';
import type { JwtPayload } from './auth-user';
import { AuthService, INVALID_CREDENTIALS } from './auth.service';
import type { PasswordHasher } from './password-hasher.service';

const SECRET = 'unit-test-secret-that-is-at-least-32-chars';

function makeUser(overrides: Partial<UserDocument> = {}): UserDocument {
  return {
    _id: new Types.ObjectId(),
    email: 'dev@example.com',
    passwordHash: 'stored-hash',
    role: Role.User,
    createdAt: new Date('2026-12-01T10:00:00Z'),
    ...overrides,
  } as UserDocument;
}

describe('AuthService', () => {
  let users: jest.Mocked<Pick<UsersService, 'create' | 'findByEmailWithPassword'>>;
  let hasher: jest.Mocked<PasswordHasher>;
  let jwt: JwtService;
  let service: AuthService;

  beforeEach(() => {
    users = { create: jest.fn(), findByEmailWithPassword: jest.fn() };
    hasher = {
      hash: jest.fn((plain: string) => Promise.resolve(`hashed:${plain}`)),
      verify: jest.fn(),
    };
    jwt = new JwtService({ secret: SECRET, signOptions: { expiresIn: 3600 } });
    const config = { get: jest.fn().mockReturnValue('1h') } as unknown as ConfigService<
      EnvironmentVariables,
      true
    >;
    service = new AuthService(users as unknown as UsersService, hasher, jwt, config);
  });

  describe('register', () => {
    it('stores only the hash and returns a token for the new user', async () => {
      const user = makeUser();
      users.create.mockResolvedValue(user);

      const res = await service.register({ email: 'dev@example.com', password: 'super-secret' });

      expect(hasher.hash).toHaveBeenCalledWith('super-secret');
      expect(users.create).toHaveBeenCalledWith({
        email: 'dev@example.com',
        passwordHash: 'hashed:super-secret',
      });
      expect(JSON.stringify(users.create.mock.calls)).not.toContain('"super-secret"');
      expect(res).toEqual({
        accessToken: expect.any(String),
        tokenType: 'Bearer',
        expiresIn: '1h',
        user: {
          id: user._id.toString(),
          email: 'dev@example.com',
          role: 'user',
          createdAt: '2026-12-01T10:00:00.000Z',
        },
      });
      expect(res.user).not.toHaveProperty('passwordHash');
    });

    it('signs a token carrying id, email and role', async () => {
      const user = makeUser({ role: Role.Admin });
      users.create.mockResolvedValue(user);

      const { accessToken } = await service.register({ email: 'a@b.co', password: 'password1' });
      const payload = await jwt.verifyAsync<JwtPayload>(accessToken);

      expect(payload).toMatchObject({ sub: user._id.toString(), email: user.email, role: 'admin' });
    });

    it('propagates a duplicate-email conflict', async () => {
      users.create.mockRejectedValue(new ConflictException('Email is already registered'));
      await expect(
        service.register({ email: 'dev@example.com', password: 'password1' }),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('login', () => {
    it('returns a token when the password matches', async () => {
      const user = makeUser();
      users.findByEmailWithPassword.mockResolvedValue(user);
      hasher.verify.mockResolvedValue(true);

      const res = await service.login({ email: 'dev@example.com', password: 'right' });

      expect(hasher.verify).toHaveBeenCalledWith('stored-hash', 'right');
      expect(res.user.email).toBe('dev@example.com');
      await expect(jwt.verifyAsync(res.accessToken)).resolves.toBeTruthy();
    });

    it('rejects a wrong password with 401', async () => {
      users.findByEmailWithPassword.mockResolvedValue(makeUser());
      hasher.verify.mockResolvedValue(false);

      await expect(service.login({ email: 'dev@example.com', password: 'wrong' })).rejects.toThrow(
        new UnauthorizedException(INVALID_CREDENTIALS),
      );
    });

    it('rejects an unknown email with the same 401 and still runs a hash check', async () => {
      users.findByEmailWithPassword.mockResolvedValue(null);
      hasher.verify.mockResolvedValue(false);

      await expect(service.login({ email: 'ghost@example.com', password: 'pw' })).rejects.toThrow(
        new UnauthorizedException(INVALID_CREDENTIALS),
      );
      // Timing equalizer: a dummy hash is computed once and verified against.
      expect(hasher.hash).toHaveBeenCalledTimes(1);
      expect(hasher.verify).toHaveBeenCalledWith(expect.stringMatching(/^hashed:/), 'pw');
    });
  });
});
