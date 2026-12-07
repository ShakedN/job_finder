import { getModelToken } from '@nestjs/mongoose';
import { type NestExpressApplication } from '@nestjs/platform-express';
import type { Model } from 'mongoose';
import { Job } from '../src/jobs/job.schema';
import { JobsService } from '../src/jobs/jobs.service';
import type { RawJob } from '../src/sources/raw-job';
import { clearDatabase, createTestApp } from './utils/test-app';

const T1 = new Date('2026-12-01T08:00:00Z');
const T2 = new Date('2026-12-02T08:00:00Z');
const T3 = new Date('2026-12-03T08:00:00Z');

const raw = (slug: string, overrides: Partial<RawJob> = {}): RawJob => ({
  url: `https://careers.acme.example/jobs/${slug}`,
  title: `Developer ${slug}`,
  company: 'Acme',
  location: 'Tel Aviv',
  description: `About ${slug}`,
  ...overrides,
});

describe('JobsService upsert / dedupe (integration)', () => {
  let app: NestExpressApplication;
  let jobs: JobsService;
  let model: Model<Job>;

  beforeAll(async () => {
    app = await createTestApp();
    jobs = app.get(JobsService);
    model = app.get<Model<Job>>(getModelToken(Job.name));
  });

  beforeEach(async () => {
    await clearDatabase(app);
  });

  afterAll(async () => {
    await app?.close();
  });

  const findBySlug = (slug: string) =>
    model
      .findOne({ normalizedUrl: `https://careers.acme.example/jobs/${slug}` })
      .lean()
      .exec();

  it('first run inserts everything; a second identical run adds 0', async () => {
    const batch = [raw('a'), raw('b'), raw('c')];

    const first = await jobs.upsertFromSource('acme', batch, T1);
    expect(first).toMatchObject({ fetched: 3, new: 3, updated: 0, unchanged: 0 });

    const second = await jobs.upsertFromSource('acme', batch, T2);
    expect(second).toMatchObject({ fetched: 3, new: 0, updated: 0, unchanged: 3 });
    expect(await model.countDocuments()).toBe(3);

    const a = await findBySlug('a');
    expect(a?.firstSeenAt).toEqual(T1); // set on insert only
    expect(a?.lastSeenAt).toEqual(T2); // refreshed every run
    expect(a?.closedAt).toBeNull();
  });

  it('counts a content change as updated and stores the new content', async () => {
    await jobs.upsertFromSource('acme', [raw('a')], T1);
    const res = await jobs.upsertFromSource(
      'acme',
      [raw('a', { title: 'Junior Developer A' })],
      T2,
    );

    expect(res).toMatchObject({ new: 0, updated: 1, unchanged: 0 });
    expect((await findBySlug('a'))?.title).toBe('Junior Developer A');
  });

  it('collapses URL variants of the same job into one document', async () => {
    const res = await jobs.upsertFromSource(
      'acme',
      [
        raw('a'),
        raw('a', { url: 'https://CAREERS.acme.example/jobs/a/?utm_source=linkedin#apply' }),
        raw('a', { url: 'https://careers.acme.example:443/jobs/a?gclid=123' }),
      ],
      T1,
    );
    expect(res).toMatchObject({ fetched: 3, new: 1, duplicatesInBatch: 2 });
    expect(await model.countDocuments()).toBe(1);

    // A later run with yet another variant is still the same job.
    const again = await jobs.upsertFromSource(
      'acme',
      [raw('a', { url: 'https://careers.acme.example/jobs/a?fbclid=x' })],
      T2,
    );
    expect(again).toMatchObject({ new: 0, unchanged: 1 });
    expect(await model.countDocuments()).toBe(1);
  });

  it('skips and reports invalid jobs without failing the batch', async () => {
    const res = await jobs.upsertFromSource(
      'acme',
      [raw('a'), raw('bad', { url: '/relative/link' }), raw('untitled', { title: '  ' })],
      T1,
    );
    expect(res.new).toBe(1);
    expect(res.invalid).toEqual([
      { url: '/relative/link', reason: expect.stringMatching(/Invalid job URL/) },
      {
        url: 'https://careers.acme.example/jobs/untitled',
        reason: expect.stringMatching(/no title/),
      },
    ]);
  });

  it('closeMissing closes only this source’s jobs that were not seen', async () => {
    await jobs.upsertFromSource('acme', [raw('a'), raw('b'), raw('c')], T1);
    await jobs.upsertFromSource(
      'other',
      [raw('x', { url: 'https://other.example/jobs/x', company: 'Other' })],
      T1,
    );

    const run = await jobs.upsertFromSource('acme', [raw('a'), raw('b')], T2);
    const closed = await jobs.closeMissing('acme', run.seenUrls, T2);

    expect(closed).toBe(1);
    expect((await findBySlug('c'))?.closedAt).toEqual(T2);
    expect((await findBySlug('a'))?.closedAt).toBeNull();
    const other = await model.findOne({ sourceId: 'other' }).lean().exec();
    expect(other?.closedAt).toBeNull();

    // Closing again is a no-op.
    expect(await jobs.closeMissing('acme', run.seenUrls, T3)).toBe(0);
  });

  it('reopens a closed job that reappears, keeping firstSeenAt', async () => {
    await jobs.upsertFromSource('acme', [raw('a')], T1);
    await jobs.closeMissing('acme', [], T2);
    expect((await findBySlug('a'))?.closedAt).toEqual(T2);

    const res = await jobs.upsertFromSource('acme', [raw('a')], T3);
    expect(res).toMatchObject({ new: 0, updated: 1 });
    const a = await findBySlug('a');
    expect(a?.closedAt).toBeNull();
    expect(a?.firstSeenAt).toEqual(T1);
  });

  it('the unique index rejects a duplicate normalizedUrl', async () => {
    await jobs.upsertFromSource('acme', [raw('a')], T1);
    const existing = await findBySlug('a');
    const { _id, ...copy } = existing!;
    expect(_id).toBeDefined();
    await expect(model.create(copy)).rejects.toMatchObject({ code: 11000 });
  });
});
