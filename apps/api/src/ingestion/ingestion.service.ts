import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  type OnModuleInit,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  type IngestionRun as IngestionRunView,
  IngestionRunStatus,
  type IngestionTrigger,
  type IngestResponse,
  type Paginated,
} from '@jobradar/shared';
import { Model, type FilterQuery, type Types } from 'mongoose';
import { JobsService } from '../jobs/jobs.service';
import { ExtractionError } from '../sources/ai/llm-job-extractor';
import { PageFetchError } from '../sources/http/polite-fetcher';
import type { SourceProvider } from '../sources/source.interface';
import { SourceRegistry } from '../sources/source-registry';
import { emptyCounts, IngestionRun } from './ingestion-run.schema';
import { toIngestionRunView } from './ingestion-run.mapper';
import type { ListRunsQuery } from './dto/list-runs.query';

/** A batch still marked running after this long is treated as dead (crashed process). */
const STALE_AFTER_MS = 60 * 60 * 1000;

/** Errors whose message is written for the run log; anything else is logged and hidden. */
const isExpected = (e: unknown): e is Error =>
  e instanceof PageFetchError || e instanceof ExtractionError;

@Injectable()
export class IngestionService implements OnModuleInit {
  private readonly logger = new Logger(IngestionService.name);
  private batchInProgress = false;

  constructor(
    @InjectModel(IngestionRun.name) private readonly runModel: Model<IngestionRun>,
    private readonly registry: SourceRegistry,
    private readonly jobs: JobsService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.runModel.createIndexes();
  }

  /**
   * Starts a batch in the background and returns at once (a page can take minutes).
   * Throws 400 for unknown source ids and 409 while another batch is running.
   */
  async start(sourceIds: string[] | undefined, trigger: IngestionTrigger): Promise<IngestResponse> {
    const { batchId, providers } = await this.prepare(sourceIds);
    void this.runBatch(batchId, providers, trigger).catch((error: unknown) =>
      this.logger.error(`Batch ${batchId} crashed`, error as Error),
    );
    return { batchId, sourceIds: providers.map((p) => p.id) };
  }

  /** Runs a batch and waits for it (CLI, cron). */
  async runNow(
    sourceIds: string[] | undefined,
    trigger: IngestionTrigger,
  ): Promise<IngestionRunView[]> {
    const { batchId, providers } = await this.prepare(sourceIds);
    return this.runBatch(batchId, providers, trigger);
  }

  /** Marks runs left `running` by a crashed or restarted process as failed. */
  async recoverInterrupted(): Promise<number> {
    const res = await this.runModel
      .updateMany(
        { status: IngestionRunStatus.Running },
        {
          $set: {
            status: IngestionRunStatus.Failed,
            finishedAt: new Date(),
            error: 'Interrupted (the server restarted during the run)',
          },
        },
      )
      .exec();
    return res.modifiedCount;
  }

  async listRuns(query: ListRunsQuery): Promise<Paginated<IngestionRunView>> {
    const { page, limit } = query;
    const filter: FilterQuery<IngestionRun> = {};
    if (query.sourceId) filter.sourceId = query.sourceId;
    if (query.status) filter.status = query.status;
    const [docs, total] = await Promise.all([
      this.runModel
        .find(filter)
        .sort({ startedAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.runModel.countDocuments(filter).exec(),
    ]);
    return {
      items: docs.map(toIngestionRunView),
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findRun(id: string): Promise<IngestionRunView | null> {
    const doc = await this.runModel.findById(id).lean().exec();
    return doc ? toIngestionRunView(doc) : null;
  }

  /** Latest run per source id. */
  async lastRuns(sourceIds: string[]): Promise<Map<string, IngestionRunView>> {
    const docs = await this.runModel
      .aggregate<IngestionRun & { _id: Types.ObjectId }>([
        { $match: { sourceId: { $in: sourceIds } } },
        { $sort: { startedAt: -1, _id: -1 } },
        { $group: { _id: '$sourceId', doc: { $first: '$$ROOT' } } },
        { $replaceWith: '$doc' },
      ])
      .exec();
    return new Map(docs.map((d) => [d.sourceId, toIngestionRunView(d)]));
  }

  private async prepare(
    sourceIds: string[] | undefined,
  ): Promise<{ batchId: string; providers: SourceProvider[] }> {
    const all = await this.registry.list();
    let providers = all;
    if (sourceIds && sourceIds.length > 0) {
      const known = new Map(all.map((p) => [p.id, p]));
      const unknown = sourceIds.filter((id) => !known.has(id));
      if (unknown.length > 0) {
        throw new BadRequestException(`Unknown or disabled source: ${unknown.join(', ')}`);
      }
      providers = [...new Set(sourceIds)].map((id) => known.get(id)!);
    }
    if (providers.length === 0) throw new BadRequestException('No enabled sources to ingest');
    if (this.batchInProgress || (await this.otherBatchRunning())) {
      throw new ConflictException('An ingestion batch is already running');
    }
    return { batchId: randomUUID(), providers };
  }

  /** Another process (API or CLI) may be ingesting; ignore runs that look abandoned. */
  private async otherBatchRunning(): Promise<boolean> {
    const since = new Date(Date.now() - STALE_AFTER_MS);
    const running = await this.runModel
      .exists({ status: IngestionRunStatus.Running, startedAt: { $gte: since } })
      .exec();
    return running !== null;
  }

  private async runBatch(
    batchId: string,
    providers: SourceProvider[],
    trigger: IngestionTrigger,
  ): Promise<IngestionRunView[]> {
    this.batchInProgress = true;
    try {
      const runs: IngestionRunView[] = [];
      // One source at a time: polite to the sites and easy on the AI rate limit.
      for (const provider of providers) runs.push(await this.runSource(batchId, provider, trigger));
      return runs;
    } finally {
      this.batchInProgress = false;
    }
  }

  /** Never throws: a failing source is recorded and the batch moves on. */
  private async runSource(
    batchId: string,
    provider: SourceProvider,
    trigger: IngestionTrigger,
  ): Promise<IngestionRunView> {
    const run = await this.runModel.create({
      batchId,
      sourceId: provider.id,
      trigger,
      status: IngestionRunStatus.Running,
      startedAt: new Date(),
    });
    const counts = emptyCounts();
    const warnings: string[] = [];

    try {
      const result = await provider.fetchJobs();
      const seenAt = new Date();
      const upsert = await this.jobs.upsertFromSource(provider.id, result.jobs, seenAt);
      counts.fetched = upsert.fetched;
      counts.new = upsert.new;
      counts.updated = upsert.updated;
      counts.unchanged = upsert.unchanged;
      counts.invalid = upsert.invalid.length + (result.invalid ?? 0);
      counts.dropped = result.dropped ?? 0;
      warnings.push(...(result.warnings ?? []));
      if (upsert.duplicatesInBatch > 0) {
        warnings.push(`${upsert.duplicatesInBatch} duplicate links merged`);
      }

      if (upsert.seenUrls.length === 0 && (await this.jobs.countOpen(provider.id)) > 0) {
        // A redesigned or broken page must not close every job we know about.
        warnings.push('No jobs found; kept existing jobs open instead of closing them');
      } else {
        counts.closed = await this.jobs.closeMissing(provider.id, upsert.seenUrls, seenAt);
      }

      run.set({
        status: IngestionRunStatus.Success,
        aiCacheHit: result.aiCacheHit ?? false,
        llm: result.llm ?? null,
      });
    } catch (error) {
      if (!isExpected(error)) {
        this.logger.error(`Source ${provider.id} failed`, error as Error);
      }
      run.set({
        status: IngestionRunStatus.Failed,
        error: isExpected(error) ? error.message : 'Unexpected error (see server logs)',
      });
    }

    run.set({ counts, warnings, finishedAt: new Date() });
    await run.save();
    return toIngestionRunView(run.toObject());
  }
}
