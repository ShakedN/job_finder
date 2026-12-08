/**
 * Runs ingestion now and waits for it, printing one line per source.
 *
 *   docker compose exec api node dist/scripts/ingest.js              (every enabled source)
 *   docker compose exec api node dist/scripts/ingest.js ai:hibob     (just one)
 *
 * AI sources need ANTHROPIC_API_KEY in .env.
 */
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { IngestionTrigger, type IngestionRun } from '@jobradar/shared';
import { AppModule } from '../app.module';
import { IngestionService } from '../ingestion/ingestion.service';

const k = (n: number): string => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));

export function formatRun(run: IngestionRun): string {
  const c = run.counts;
  if (run.status !== 'success')
    return `${run.sourceId.padEnd(14)} FAILED: ${run.error ?? 'unknown'}`;
  const ai = run.aiCacheHit
    ? 'AI: cached (page unchanged)'
    : run.llm
      ? `AI: ${k(run.llm.inputTokens)} in / ${k(run.llm.outputTokens)} out`
      : 'AI: not used';
  return [
    run.sourceId.padEnd(14),
    [
      `fetched ${c.fetched}`,
      `new ${c.new}`,
      `updated ${c.updated}`,
      `unchanged ${c.unchanged}`,
      `closed ${c.closed}`,
      `invalid ${c.invalid}`,
      `dropped ${c.dropped}`,
      ai,
    ].join(' · '),
  ].join(' ');
}

async function main(): Promise<void> {
  const sourceIds = process.argv.slice(2).filter((a) => !a.startsWith('-'));
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const runs = await app
      .get(IngestionService)
      .runNow(sourceIds.length > 0 ? sourceIds : undefined, IngestionTrigger.Cli);
    for (const run of runs) {
      console.log(formatRun(run));
      for (const w of run.warnings) console.log(`${''.padEnd(14)}   note: ${w}`);
    }
    if (runs.some((r) => r.status !== 'success')) process.exitCode = 1;
  } catch (error) {
    console.error((error as Error).message);
    process.exitCode = 1;
  } finally {
    await app.close();
  }
}

if (require.main === module) void main();
