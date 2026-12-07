import { type NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { clearDatabase, createTestApp, DEFAULT_PASSWORD, registerUser } from './utils/test-app';

describe('Auth + users (e2e)', () => {
  let app: NestExpressApplication;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    await clearDatabase(app);
  });

  afterAll(async () => {
    await app?.close();
  });

  describe('happy path', () => {
    it('register → login → /me', async () => {
      const registered = await http()
        .post('/api/auth/register')
        .send({ email: '  Dev@Example.COM ', password: DEFAULT_PASSWORD })
        .expect(201);
      expect(registered.body).toEqual({
        accessToken: expect.any(String),
        tokenType: 'Bearer',
        expiresIn: '15m',
        user: {
          id: expect.any(String),
          email: 'dev@example.com',
          role: 'user',
          createdAt: expect.any(String),
        },
      });

      const login = await http()
        .post('/api/auth/login')
        .send({ email: 'DEV@example.com', password: DEFAULT_PASSWORD })
        .expect(200);
      expect(login.body.user.id).toBe(registered.body.user.id);

      const me = await http()
        .get('/api/me')
        .set('Authorization', `Bearer ${login.body.accessToken}`)
        .expect(200);
      expect(me.body).toEqual(registered.body.user);

      for (const res of [registered, login, me]) {
        expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|argon2/);
      }
    });
  });

  describe('register', () => {
    it('duplicate email → 409 (case-insensitive)', async () => {
      await registerUser(app, 'dup@example.com');
      const res = await http()
        .post('/api/auth/register')
        .send({ email: 'DUP@example.com', password: DEFAULT_PASSWORD })
        .expect(409);
      expect(res.body).toMatchObject({
        statusCode: 409,
        error: 'Conflict',
        message: 'Email is already registered',
      });
    });

    it.each([
      ['an invalid email', { email: 'not-an-email', password: DEFAULT_PASSWORD }, /email/],
      ['a short password', { email: 'a@b.co', password: 'short' }, /password/],
      ['a missing password', { email: 'a@b.co' }, /password/],
      ['a non-string email', { email: 42, password: DEFAULT_PASSWORD }, /email/],
    ])('invalid DTO (%s) → 400', async (_case, body, field) => {
      const res = await http().post('/api/auth/register').send(body).expect(400);
      expect(res.body).toMatchObject({ statusCode: 400, error: 'Bad Request' });
      expect(JSON.stringify(res.body.message)).toMatch(field);
    });

    it('rejects extra fields, so clients cannot self-assign a role → 400', async () => {
      const res = await http()
        .post('/api/auth/register')
        .send({ email: 'sneaky@example.com', password: DEFAULT_PASSWORD, role: 'admin' })
        .expect(400);
      expect(res.body.message).toContain('property role should not exist');
    });
  });

  describe('login', () => {
    it('wrong password → 401', async () => {
      await registerUser(app, 'dev@example.com');
      const res = await http()
        .post('/api/auth/login')
        .send({ email: 'dev@example.com', password: 'wrong-password' })
        .expect(401);
      expect(res.body).toMatchObject({ statusCode: 401, message: 'Invalid email or password' });
    });

    it('unknown email → the same 401', async () => {
      const res = await http()
        .post('/api/auth/login')
        .send({ email: 'ghost@example.com', password: DEFAULT_PASSWORD })
        .expect(401);
      expect(res.body.message).toBe('Invalid email or password');
    });

    it('invalid DTO → 400', async () => {
      await http().post('/api/auth/login').send({ email: 'dev@example.com' }).expect(400);
    });
  });

  describe('/me', () => {
    it('missing token → 401', async () => {
      const res = await http().get('/api/me').expect(401);
      expect(res.body).toMatchObject({
        statusCode: 401,
        error: 'Unauthorized',
        message: 'Missing bearer token',
        path: '/api/me',
      });
    });

    it('tampered token → 401', async () => {
      const { accessToken } = await registerUser(app, 'dev@example.com');
      const [header, , signature] = accessToken.split('.');
      const forgedPayload = Buffer.from(
        JSON.stringify({ sub: 'x', email: 'dev@example.com', role: 'admin' }),
      ).toString('base64url');
      await http()
        .get('/api/me')
        .set('Authorization', `Bearer ${header}.${forgedPayload}.${signature}`)
        .expect(401);
    });

    it('garbage token → 401', async () => {
      await http().get('/api/me').set('Authorization', 'Bearer not.a.jwt').expect(401);
    });

    it('valid token for a deleted user → 401', async () => {
      const { accessToken } = await registerUser(app, 'gone@example.com');
      await clearDatabase(app);
      await http().get('/api/me').set('Authorization', `Bearer ${accessToken}`).expect(401);
    });
  });
});
