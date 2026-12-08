import { BadRequestException, Injectable, type OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { type JobListItem, JobSort, JobStatus, type Paginated } from '@jobradar/shared';
import { type AnyBulkWriteOperation, type FilterQuery, Model, type SortOrder } from 'mongoose';
import type { RawJob } from '../sources/raw-job';
import { type NormalizedJob, normalizeRawJob } from './job-content';
import { toJobListItem } from './job.mapper';
import { Job, type JobDocument } from './job.schema';
import type { ListJobsQuery } from './dto/list-jobs.query';

export interface InvalidJob {
  url: string;
  reason: string;
}

export interface UpsertResult {
  /** Jobs the source returned (including invalid ones and in-batch duplicates). */
  fetched: number;
  new: number;
  /** Content changed, or a closed job reappeared. */
  updated: number;
  unchanged: number;
  /** Same normalized URL more than once in one batch; merged (last wins). */
  duplicatesInBatch: number;
  invalid: InvalidJob[];
  /** Normalized URLs seen in this batch (input for closeMissing). */
  seenUrls: string[];
}

const escapeRegex = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

@Injectable()
export class JobsService implements OnModuleInit {
  constructor(@InjectModel(Job.name) private readonly jobModel: Model<Job>) {}

  /** Make sure the unique dedupe index exists before the first write. */
  async onModuleInit(): Promise<void> {
    await this.jobModel.createIndexes();
  }

  /**
   * Inserts new jobs and refreshes known ones, deduplicated by normalized URL.
   * `firstSeenAt` is set only on insert; `lastSeenAt` on every sighting; a sighting reopens a
   * closed job. Invalid jobs are skipped and reported, never fatal for the batch.
   */
  async upsertFromSource(
    sourceId: string,
    rawJobs: RawJob[],
    seenAt: Date = new Date(),
  ): Promise<UpsertResult> {
    const invalid: InvalidJob[] = [];
    const byUrl = new Map<string, NormalizedJob>();
    for (const raw of rawJobs) {
      try {
        const job = normalizeRawJob(raw);
        byUrl.set(job.normalizedUrl, job);
      } catch (error) {
        invalid.push({ url: String(raw?.url), reason: (error as Error).message });
      }
    }
    const jobs = [...byUrl.values()];
    const result: UpsertResult = {
      fetched: rawJobs.length,
      new: 0,
      updated: 0,
      unchanged: 0,
      duplicatesInBatch: rawJobs.length - invalid.length - jobs.length,
      invalid,
      seenUrls: [...byUrl.keys()],
    };
    if (jobs.length === 0) return result;

    const existing = await this.jobModel
      .find(
        { normalizedUrl: { $in: result.seenUrls } },
        { normalizedUrl: 1, contentHash: 1, closedAt: 1 },
      )
      .lean()
      .exec();
    const known = new Map(existing.map((j) => [j.normalizedUrl, j]));

    const ops: AnyBulkWriteOperation<Job>[] = jobs.map((job) => {
      const prev = known.get(job.normalizedUrl);
      if (!prev) result.new++;
      else if (prev.contentHash !== job.contentHash || prev.closedAt) result.updated++;
      else result.unchanged++;

      return {
        updateOne: {
          filter: { normalizedUrl: job.normalizedUrl },
          update: {
            $setOnInsert: { firstSeenAt: seenAt },
            $set: { ...job, sourceId, lastSeenAt: seenAt, closedAt: null },
          },
          upsert: true,
        },
      };
    });
    await this.jobModel.bulkWrite(ops, { ordered: false });
    return result;
  }

  /** Closes this source's open jobs that were not seen in the latest successful run. */
  async closeMissing(
    sourceId: string,
    seenUrls: string[],
    closedAt: Date = new Date(),
  ): Promise<number> {
    const res = await this.jobModel
      .updateMany(
        { sourceId, closedAt: null, normalizedUrl: { $nin: seenUrls } },
        { $set: { closedAt } },
      )
      .exec();
    return res.modifiedCount;
  }

  /** Open jobs currently attributed to a source. */
  countOpen(sourceId: string): Promise<number> {
    return this.jobModel.countDocuments({ sourceId, closedAt: null }).exec();
  }

  async list(query: ListJobsQuery): Promise<Paginated<JobListItem>> {
    const { page, limit } = query;
    const sort = query.sort ?? (query.q ? JobSort.Relevance : JobSort.Newest);
    if (sort === JobSort.Relevance && !query.q) {
      throw new BadRequestException('sort=relevance requires a q search');
    }

    const filter = this.buildFilter(query);
    const projection: Record<string, unknown> = { description: 0 };
    let order: Record<string, SortOrder | { $meta: 'textScore' }>;
    if (sort === JobSort.Relevance) {
      projection.score = { $meta: 'textScore' };
      order = { score: { $meta: 'textScore' }, firstSeenAt: -1, _id: -1 };
    } else {
      const dir = sort === JobSort.Oldest ? 1 : -1;
      order = { firstSeenAt: dir, _id: dir };
    }

    const [docs, total] = await Promise.all([
      this.jobModel
        .find(filter, projection)
        .sort(order)
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.jobModel.countDocuments(filter).exec(),
    ]);

    return {
      items: docs.map(toJobListItem),
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    };
  }

  findById(id: string): Promise<JobDocument | null> {
    return this.jobModel.findById(id).exec();
  }

  private buildFilter(query: ListJobsQuery): FilterQuery<Job> {
    const filter: FilterQuery<Job> = {};
    if (query.status === JobStatus.Open) filter.closedAt = null;
    if (query.status === JobStatus.Closed) filter.closedAt = { $ne: null };
    if (query.q) filter.$text = { $search: query.q };
    if (query.company) filter.company = { $regex: escapeRegex(query.company), $options: 'i' };
    if (query.location) filter.location = { $regex: escapeRegex(query.location), $options: 'i' };
    if (query.remote !== undefined) filter.isRemote = query.remote;
    if (query.sourceId) filter.sourceId = query.sourceId;
    if (query.seenAfter) filter.firstSeenAt = { $gt: new Date(query.seenAfter) };
    return filter;
  }
}
