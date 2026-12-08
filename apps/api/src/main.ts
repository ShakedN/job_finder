import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { type NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import type { EnvironmentVariables } from './config/env.validation';
import { API_PREFIX, configureApp } from './configure-app';
import { IngestionService } from './ingestion/ingestion.service';

async function bootstrap(): Promise<void> {
  const app = configureApp(await NestFactory.create<NestExpressApplication>(AppModule));
  const port = app.get<ConfigService<EnvironmentVariables, true>>(ConfigService).get('API_PORT', {
    infer: true,
  });
  const interrupted = await app.get(IngestionService).recoverInterrupted();
  if (interrupted > 0)
    Logger.warn(`Marked ${interrupted} interrupted ingestion run(s) as failed`, 'Bootstrap');
  await app.listen(port, '0.0.0.0');
  Logger.log(`API listening on :${port}/${API_PREFIX} (docs at /${API_PREFIX}/docs)`, 'Bootstrap');
}

void bootstrap();
