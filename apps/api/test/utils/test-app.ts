import { getConnectionToken } from '@nestjs/mongoose';
import { type NestExpressApplication } from '@nestjs/platform-express';
import { Test, type TestingModuleBuilder } from '@nestjs/testing';
import type { AuthResponse } from '@jobradar/shared';
import type { Connection } from 'mongoose';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/configure-app';

/** Boots the full app exactly as main.ts configures it, with optional provider overrides. */
export async function createTestApp(
  customize: (builder: TestingModuleBuilder) => TestingModuleBuilder = (b) => b,
): Promise<NestExpressApplication> {
  const moduleRef = await customize(Test.createTestingModule({ imports: [AppModule] })).compile();
  const app = configureApp(moduleRef.createNestApplication<NestExpressApplication>());
  await app.init();
  return app;
}

/** Empties every collection but keeps indexes (e.g. the unique email index). */
export async function clearDatabase(app: NestExpressApplication): Promise<void> {
  const connection = app.get<Connection>(getConnectionToken());
  await Promise.all(Object.values(connection.collections).map((c) => c.deleteMany({})));
}

export const DEFAULT_PASSWORD = 'correct-horse-battery';

export async function registerUser(
  app: NestExpressApplication,
  email: string,
  password = DEFAULT_PASSWORD,
): Promise<AuthResponse> {
  const res = await request(app.getHttpServer())
    .post('/api/auth/register')
    .send({ email, password })
    .expect(201);
  return res.body as AuthResponse;
}
