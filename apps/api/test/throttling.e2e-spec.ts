import { type NestExpressApplication } from '@nestjs/platform-express';
import { getOptionsToken } from '@nestjs/throttler';
import request from 'supertest';
import { LOGIN_THROTTLER, REGISTER_THROTTLER } from '../src/auth/throttling';
import { clearDatabase, createTestApp } from './utils/test-app';

describe('Auth rate limiting (e2e)', () => {
  let app: NestExpressApplication;
  const http = () => request(app.getHttpServer());
  const LIMIT = 2;

  beforeAll(async () => {
    app = await createTestApp((builder) =>
      builder.overrideProvider(getOptionsToken()).useValue({
        errorMessage: 'Too many attempts, please try again later',
        throttlers: [
          { name: LOGIN_THROTTLER, ttl: 60_000, limit: LIMIT },
          { name: REGISTER_THROTTLER, ttl: 60_000, limit: LIMIT },
        ],
      }),
    );
    await clearDatabase(app);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('login: requests over the limit get 429 in the standard error shape', async () => {
    const attempt = () =>
      http().post('/api/auth/login').send({ email: 'x@example.com', password: 'whatever1' });

    for (let i = 0; i < LIMIT; i++) await attempt().expect(401);
    const res = await attempt().expect(429);
    expect(res.body).toMatchObject({
      statusCode: 429,
      error: 'Too Many Requests',
      message: 'Too many attempts, please try again later',
      path: '/api/auth/login',
    });
  });

  it('register has its own budget, separate from login', async () => {
    for (let i = 0; i < LIMIT; i++) {
      await http()
        .post('/api/auth/register')
        .send({ email: `user${i}@example.com`, password: 'password-123' })
        .expect(201);
    }
    await http()
      .post('/api/auth/register')
      .send({ email: 'one-more@example.com', password: 'password-123' })
      .expect(429);
  });

  it('non-auth routes are not throttled', async () => {
    for (let i = 0; i < LIMIT + 3; i++) await http().get('/api/health').expect(200);
  });
});
