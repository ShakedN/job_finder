/**
 * Seeds the shared job pool with demo jobs (source id `seed`).
 *
 *   npm run seed -w @jobradar/api                 (after `npm run build`)
 *   docker compose exec api node dist/scripts/seed-jobs.js
 *
 * Run it twice: the second run reports `new 0`. Pass `--close-demo` to leave out the last two
 * jobs, which closes them; a normal run afterwards reopens them.
 */
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { JobsService } from '../jobs/jobs.service';
import { SEED_JOBS } from './seed-data';

const SOURCE_ID = 'seed';

async function main(): Promise<void> {
  const closeDemo = process.argv.includes('--close-demo');
  const jobs = closeDemo ? SEED_JOBS.slice(0, SEED_JOBS.length - 5) : SEED_JOBS;

  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const jobsService = app.get(JobsService);
    const now = new Date();
    const result = await jobsService.upsertFromSource(SOURCE_ID, jobs, now);
    const closed = await jobsService.closeMissing(SOURCE_ID, result.seenUrls, now);

    console.log(
      [
        `fetched ${result.fetched}`,
        `new ${result.new}`,
        `updated ${result.updated}`,
        `unchanged ${result.unchanged}`,
        `merged duplicates ${result.duplicatesInBatch}`,
        `closed ${closed}`,
        `invalid ${result.invalid.length}`,
      ].join(' · '),
    );
    for (const { url, reason } of result.invalid) console.warn(`  skipped ${url}: ${reason}`);
  } finally {
    await app.close();
  }
}

void main();
