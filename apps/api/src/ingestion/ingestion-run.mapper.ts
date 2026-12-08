import type { IngestionRun as IngestionRunView } from '@jobradar/shared';
import type { Types } from 'mongoose';
import { emptyCounts, type IngestionRun } from './ingestion-run.schema';

type RunLike = IngestionRun & { _id: Types.ObjectId | string };

export function toIngestionRunView(run: RunLike): IngestionRunView {
  return {
    id: String(run._id),
    batchId: run.batchId,
    sourceId: run.sourceId,
    trigger: run.trigger,
    status: run.status,
    startedAt: run.startedAt.toISOString(),
    finishedAt: run.finishedAt ? run.finishedAt.toISOString() : null,
    counts: { ...emptyCounts(), ...run.counts },
    aiCacheHit: run.aiCacheHit ?? false,
    llm: run.llm ?? null,
    warnings: run.warnings ?? [],
    error: run.error ?? null,
  };
}
