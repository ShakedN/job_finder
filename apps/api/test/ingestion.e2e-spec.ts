import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Logger } from '@nestjs/common';
import { type NestExpressApplication } from '@nestjs/platform-express';
import {
  type AuthResponse,
  type IngestionRun,
  IngestionRunStatus,
  IngestionTrigger,
  type Paginated,
  Role,
  type SourceSummary,
} from '@jobradar/shared';
import request from 'supertest';
import { IngestionService } from '../src/ingestion/ingestion.service';
import { JobsService } from '../src/jobs/jobs.service';
import { JOB_EXTRACTOR, type JobExtractor } from '../src/sources/ai/llm-job-extractor';
import { CAREER_PAGE_CONFIGS } from '../src/sources/career-pages.config';
import { PageFetchError, PoliteFetcher } from '../src/sources/http/polite-fetcher';
import type { RawJob } from '../src/sources/raw-job';
import type { SourceFetchResult, SourceProvider } from '../src/sources/source.interface';
import { SOURCE_PROVIDERS } from '../src/sources/source.interface';
import { SourcesService } from '../src/sources/sources.service';
import { UsersService } from '../src/users/users.service';
import { clearDatabase, createTestApp, DEFAULT_PASSWORD, registerUser } from './utils/test-app';

const FIXTURE_URL = 'https://careers.acme.example/';
const fixtureHtml = readFileSync(
  join(__dirname, 'fixtures/career-pages/acme-careers.html'),
  'utf8',
);

/** A class-based source whose output each test controls. */
class FakeSource implements SourceProvider {
  readonly name: string;
  jobs: RawJob[] = [];
  error: Error | null = null;
  calls = 0;

  constructor(readonly id: string) {
    this.name = `Fake ${id}`;
  }

  fetchJobs(): Promise<SourceFetchResult> {
    this.calls++;
    return this.error ? Promise.reject(this.error) : Promise.resolve({ jobs: this.jobs });
  }
}

const job = (source: string, n: number): RawJob => ({
  url: `https://${source}.example/jobs/${n}`,
  title: `Junior Developer ${n}`,
  company: source,
  location: 'Tel Aviv',
});

/** Stands in for Claude: returns every link marker whose text looks like a job title. */
const fakeExtractor: jest.Mocked<JobExtractor> = {
  model: 'fake-model',
  extract: jest.fn(({ text }) =>
    Promise.resolve({
      usage: { model: 'fake-model', inputTokens: 1500, outputTokens: 120, cacheReadTokens: 0 },
      output: {
        jobs: [...text.matchAll(/\[L(\d+)\] ([^\n[]+)/g)]
          .filter((m) => /Developer|Engineer|QA/.test(m[2]!))
          .map((m) => ({
            linkId: Number(m[1]),
            title: m[2]!.trim(),
            location: null,
            department: null,
            isRemote: null,
          })),
      },
    }),
  ),
};

describe('Ingestion (e2e)', () => {
  let app: NestExpressApplication;
  let ingestion: IngestionService;
  let jobsService: JobsService;
  const alpha = new FakeSource('fake:alpha');
  const beta = new FakeSource('fake:beta');
  const fetchHtml = jest.fn();
  let adminToken: string;
  let userToken: string;

  beforeAll(async () => {
    app = await createTestApp((b) =>
      b
        .overrideProvider(SOURCE_PROVIDERS)
        .useValue([alpha, beta])
        .overrideProvider(CAREER_PAGE_CONFIGS)
        .useValue([{ id: 'ai:acme', company: 'Acme Robotics', url: FIXTURE_URL }])
        .overrideProvider(PoliteFetcher)
        .useValue({ fetchHtml })
        .overrideProvider(JOB_EXTRACTOR)
        .useValue(fakeExtractor),
    );
    ingestion = app.get(IngestionService);
    jobsService = app.get(JobsService);
  });

  beforeEach(async () => {
    await clearDatabase(app);
    await app.get(SourcesService).syncConfig();
    for (const s of [alpha, beta]) {
      s.jobs = [job(s.id.slice(5), 1), job(s.id.slice(5), 2)];
      s.error = null;
      s.calls = 0;
    }
    fetchHtml.mockReset().mockResolvedValue({ url: FIXTURE_URL, html: fixtureHtml });
    fakeExtractor.extract.mockClear();

    userToken = (await registerUser(app, 'user@example.com')).accessToken;
    await registerUser(app, 'admin@example.com');
    await app.get(UsersService).setRole('admin@example.com', Role.Admin);
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'admin@example.com', password: DEFAULT_PASSWORD })
      .expect(200);
    adminToken = (login.body as AuthResponse).accessToken;
  });

  afterAll(async () => {
    await app?.close();
  });

  describe('IngestionService', () => {
    it('ingests every source and logs one run per source', async () => {
      const runs = await ingestion.runNow(undefined, IngestionTrigger.Cli);
      expect(runs.map((r) => [r.sourceId, r.status])).toEqual([
        ['fake:alpha', 'success'],
        ['fake:beta', 'success'],
        ['ai:acme', 'success'],
      ]);
      expect(runs[0]!.counts).toMatchObject({ fetched: 2, new: 2, closed: 0 });
      expect(runs[0]!.trigger).toBe('cli');
      expect(runs[0]!.finishedAt).not.toBeNull();
    });

    it('reads a career page with AI and adds 0 duplicates on the second run (AI cached)', async () => {
      const [first] = await ingestion.runNow(['ai:acme'], IngestionTrigger.Cli);
      expect(first).toMatchObject({
        status: 'success',
        aiCacheHit: false,
        llm: { model: 'fake-model', inputTokens: 1500, outputTokens: 120 },
        counts: { fetched: 4, new: 4, dropped: 0 },
      });

      const [second] = await ingestion.runNow(['ai:acme'], IngestionTrigger.Cli);
      expect(second).toMatchObject({
        status: 'success',
        aiCacheHit: true,
        llm: null,
        counts: { fetched: 4, new: 0, unchanged: 4, closed: 0 },
      });
      expect(fakeExtractor.extract).toHaveBeenCalledTimes(1);

      const listed = await jobsService.list({ sourceId: 'ai:acme', page: 1, limit: 20 } as never);
      expect(listed.total).toBe(4);
      expect(listed.items.map((j) => j.company)).toEqual(Array(4).fill('Acme Robotics'));
    });

    it('keeps going when one source fails, and records the error', async () => {
      const logError = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
      alpha.error = new PageFetchError('robots.txt disallows /careers');
      fetchHtml.mockRejectedValue(new Error('boom: internal detail'));
      const runs = await ingestion.runNow(undefined, IngestionTrigger.Cli);
      expect(runs.map((r) => r.status)).toEqual(['failed', 'success', 'failed']);
      expect(runs[0]!.error).toBe('robots.txt disallows /careers');
      expect(runs[2]!.error).toBe('Unexpected error (see server logs)');
      expect(beta.calls).toBe(1);
      expect(logError).toHaveBeenCalledTimes(1);
      logError.mockRestore();
    });

    it('closes jobs that disappeared, but only after a successful fetch', async () => {
      await ingestion.runNow(['fake:alpha'], IngestionTrigger.Cli);
      alpha.jobs = [job('alpha', 1)];
      const [run] = await ingestion.runNow(['fake:alpha'], IngestionTrigger.Cli);
      expect(run!.counts).toMatchObject({ unchanged: 1, closed: 1 });

      alpha.error = new PageFetchError('HTTP 503 from alpha.example');
      await ingestion.runNow(['fake:alpha'], IngestionTrigger.Cli);
      expect(await jobsService.countOpen('fake:alpha')).toBe(1);
    });

    it('does not close everything when a source suddenly returns no jobs', async () => {
      await ingestion.runNow(['fake:alpha'], IngestionTrigger.Cli);
      alpha.jobs = [];
      const [run] = await ingestion.runNow(['fake:alpha'], IngestionTrigger.Cli);
      expect(run!.counts.closed).toBe(0);
      expect(run!.warnings).toContain(
        'No jobs found; kept existing jobs open instead of closing them',
      );
      expect(await jobsService.countOpen('fake:alpha')).toBe(2);
    });

    it('rejects a second batch while one is running', async () => {
      let release!: () => void;
      alpha.fetchJobs = () =>
        new Promise((resolve) => {
          release = () => resolve({ jobs: [] });
        });
      const first = ingestion.runNow(['fake:alpha'], IngestionTrigger.Cli);
      await new Promise((r) => setTimeout(r, 50));
      await expect(ingestion.runNow(['fake:beta'], IngestionTrigger.Cli)).rejects.toThrow(
        'already running',
      );
      release();
      await first;
      alpha.fetchJobs = FakeSource.prototype.fetchJobs.bind(alpha);
    });

    it('marks runs interrupted by a restart as failed', async () => {
      let release!: () => void;
      alpha.fetchJobs = () =>
        new Promise((resolve) => {
          release = () => resolve({ jobs: [] });
        });
      const pending = ingestion.runNow(['fake:alpha'], IngestionTrigger.Cli);
      await new Promise((r) => setTimeout(r, 50));
      expect(await ingestion.recoverInterrupted()).toBe(1);
      const { items } = await ingestion.listRuns({ page: 1, limit: 10 });
      expect(items[0]).toMatchObject({
        status: 'failed',
        error: expect.stringContaining('Interrupted'),
      });
      release();
      await pending;
      alpha.fetchJobs = FakeSource.prototype.fetchJobs.bind(alpha);
    });
  });

  describe('HTTP', () => {
    const server = () => app.getHttpServer();

    it('POST /api/ingest requires a token and the admin role', async () => {
      await request(server()).post('/api/ingest').send({}).expect(401);
      await request(server())
        .post('/api/ingest')
        .set('authorization', `Bearer ${userToken}`)
        .send({})
        .expect(403);
      await request(server())
        .get('/api/ingest/runs')
        .set('authorization', `Bearer ${userToken}`)
        .expect(403);
      await request(server())
        .get('/api/sources')
        .set('authorization', `Bearer ${userToken}`)
        .expect(403);
    });

    it('POST /api/ingest validates the body', async () => {
      const auth = { authorization: `Bearer ${adminToken}` };
      await request(server())
        .post('/api/ingest')
        .set(auth)
        .send({ sourceIds: ['nope'] })
        .expect(400);
      await request(server())
        .post('/api/ingest')
        .set(auth)
        .send({ sourceIds: 'ai:acme' })
        .expect(400);
      await request(server()).post('/api/ingest').set(auth).send({ force: true }).expect(400);
    });

    it('starts a batch in the background and exposes the run log', async () => {
      const auth = { authorization: `Bearer ${adminToken}` };
      const res = await request(server())
        .post('/api/ingest')
        .set(auth)
        .send({ sourceIds: ['fake:alpha', 'ai:acme'] })
        .expect(202);
      expect(res.body).toEqual({
        batchId: expect.any(String),
        sourceIds: ['fake:alpha', 'ai:acme'],
      });

      let runs: Paginated<IngestionRun> = {
        items: [],
        page: 1,
        limit: 20,
        total: 0,
        totalPages: 0,
      };
      for (let i = 0; i < 50; i++) {
        runs = (await request(server()).get('/api/ingest/runs').set(auth).expect(200))
          .body as Paginated<IngestionRun>;
        if (runs.total === 2 && runs.items.every((r) => r.status !== IngestionRunStatus.Running))
          break;
        await new Promise((r) => setTimeout(r, 20));
      }
      expect(runs.items.map((r) => r.status)).toEqual(['success', 'success']);

      const one = await request(server())
        .get(`/api/ingest/runs/${runs.items[0]!.id}`)
        .set(auth)
        .expect(200);
      expect(one.body).toMatchObject({
        id: runs.items[0]!.id,
        batchId: (res.body as { batchId: string }).batchId,
      });
      await request(server())
        .get('/api/ingest/runs/0123456789abcdef01234567')
        .set(auth)
        .expect(404);
      await request(server()).get('/api/ingest/runs/not-an-id').set(auth).expect(400);

      const filtered = await request(server())
        .get('/api/ingest/runs?sourceId=ai:acme&status=success')
        .set(auth)
        .expect(200);
      expect((filtered.body as Paginated<IngestionRun>).total).toBe(1);
      await request(server()).get('/api/ingest/runs?status=weird').set(auth).expect(400);

      const sources = await request(server()).get('/api/sources').set(auth).expect(200);
      const byId = new Map((sources.body as SourceSummary[]).map((s) => [s.id, s]));
      expect(byId.get('ai:acme')).toMatchObject({
        kind: 'ai-career-page',
        company: 'Acme Robotics',
        enabled: true,
        lastRun: { status: 'success', counts: expect.objectContaining({ new: 4 }) },
      });
      expect(byId.get('fake:beta')).toMatchObject({ kind: 'builtin', lastRun: null });
    });
  });
});
