import { type NestExpressApplication } from '@nestjs/platform-express';
import type { JobDetail, JobListItem, Paginated } from '@jobradar/shared';
import request from 'supertest';
import { JobsService } from '../src/jobs/jobs.service';
import type { RawJob } from '../src/sources/raw-job';
import { clearDatabase, createTestApp, registerUser } from './utils/test-app';

type Page = Paginated<JobListItem>;

const day = (n: number) => new Date(Date.UTC(2026, 11, n, 8));

/** Each job is inserted on its own day so "newest first" ordering is predictable. */
const FIXTURES: Array<[number, string, RawJob]> = [
  [
    1,
    'acme',
    {
      url: 'https://acme.example/jobs/1',
      title: 'Junior Backend Developer',
      company: 'Acme',
      location: 'Tel Aviv',
      description: 'Node.js and MongoDB. 0-2 years.',
    },
  ],
  [
    2,
    'acme',
    {
      url: 'https://acme.example/jobs/2',
      title: 'Senior Data Engineer',
      company: 'Acme',
      location: 'Tel Aviv',
      description: 'Spark. 5+ years.',
    },
  ],
  [
    3,
    'beta',
    {
      url: 'https://beta.example/jobs/3',
      title: 'Frontend Developer',
      company: 'Beta Systems',
      location: 'Haifa',
      description: 'React and TypeScript.',
    },
  ],
  [
    4,
    'beta',
    {
      url: 'https://beta.example/jobs/4',
      title: 'Junior QA Engineer',
      company: 'Beta Systems',
      location: null,
      isRemote: true,
      description: 'Playwright tests.',
    },
  ],
  [
    5,
    'gamma',
    {
      url: 'https://gamma.example/jobs/5',
      title: 'Cloud Engineer',
      company: 'Gamma (Cloud)',
      location: 'Tel Aviv-Yafo',
      isRemote: true,
      description: 'Terraform and Kubernetes. Junior friendly.',
    },
  ],
];

describe('Jobs API (e2e)', () => {
  let app: NestExpressApplication;
  let token: string;
  const http = () => request(app.getHttpServer());
  const list = (query: Record<string, string | number | boolean> = {}) =>
    http().get('/api/jobs').query(query).set('Authorization', `Bearer ${token}`);
  const titles = (res: { body: Page }) => res.body.items.map((j) => j.title);

  beforeAll(async () => {
    app = await createTestApp();
    await clearDatabase(app);
    ({ accessToken: token } = await registerUser(app, 'jobs-e2e@example.com'));

    const jobs = app.get(JobsService);
    for (const [d, source, job] of FIXTURES) await jobs.upsertFromSource(source, [job], day(d));
    // Job 2 disappears from its source on day 6 → closed.
    await jobs.closeMissing('acme', ['https://acme.example/jobs/1'], day(6));
  });

  afterAll(async () => {
    await app?.close();
  });

  it('requires a token → 401', async () => {
    await http().get('/api/jobs').expect(401);
  });

  it('lists open jobs, newest first, with pagination metadata', async () => {
    const res = await list().expect(200);
    expect(titles(res)).toEqual([
      'Cloud Engineer',
      'Junior QA Engineer',
      'Frontend Developer',
      'Junior Backend Developer',
    ]);
    expect(res.body).toMatchObject({ page: 1, limit: 20, total: 4, totalPages: 1 });
  });

  it('list items do not include the description', async () => {
    const res = await list().expect(200);
    for (const item of res.body.items) expect(item).not.toHaveProperty('description');
    expect(res.body.items[0]).toEqual({
      id: expect.any(String),
      title: 'Cloud Engineer',
      company: 'Gamma (Cloud)',
      location: 'Tel Aviv-Yafo',
      isRemote: true,
      department: null,
      url: 'https://gamma.example/jobs/5',
      sourceId: 'gamma',
      postedAt: null,
      firstSeenAt: day(5).toISOString(),
      lastSeenAt: day(5).toISOString(),
      closedAt: null,
    });
  });

  it('paginates without overlap', async () => {
    const p1 = await list({ limit: 2, page: 1 }).expect(200);
    const p2 = await list({ limit: 2, page: 2 }).expect(200);
    const p3 = await list({ limit: 2, page: 3 }).expect(200);
    expect(p1.body).toMatchObject({ total: 4, totalPages: 2 });
    expect([...titles(p1), ...titles(p2)]).toHaveLength(4);
    expect(new Set([...titles(p1), ...titles(p2)]).size).toBe(4);
    expect(p3.body.items).toEqual([]);
  });

  it('sort=oldest reverses the order', async () => {
    const res = await list({ sort: 'oldest' }).expect(200);
    expect(titles(res)[0]).toBe('Junior Backend Developer');
  });

  it.each<[string, Record<string, string | boolean>, string[]]>([
    ['status=closed', { status: 'closed' }, ['Senior Data Engineer']],
    [
      'status=all',
      { status: 'all' },
      [
        'Cloud Engineer',
        'Junior QA Engineer',
        'Frontend Developer',
        'Senior Data Engineer',
        'Junior Backend Developer',
      ],
    ],
    [
      'company (contains, case-insensitive)',
      { company: 'beta' },
      ['Junior QA Engineer', 'Frontend Developer'],
    ],
    ['company with regex characters is escaped', { company: 'Gamma (Cloud)' }, ['Cloud Engineer']],
    [
      'location (contains)',
      { location: 'tel aviv' },
      ['Cloud Engineer', 'Junior Backend Developer'],
    ],
    ['remote=true', { remote: 'true' }, ['Cloud Engineer', 'Junior QA Engineer']],
    ['remote=false', { remote: 'false' }, ['Frontend Developer', 'Junior Backend Developer']],
    ['sourceId', { sourceId: 'beta' }, ['Junior QA Engineer', 'Frontend Developer']],
    ['seenAfter', { seenAfter: day(3).toISOString() }, ['Cloud Engineer', 'Junior QA Engineer']],
    ['combined filters', { location: 'tel aviv', remote: 'false' }, ['Junior Backend Developer']],
  ])('filters by %s', async (_case, query, expected) => {
    const res = await list(query).expect(200);
    expect(titles(res)).toEqual(expected);
    expect(res.body.total).toBe(expected.length);
  });

  it('q searches title/company/description, title matches ranked first', async () => {
    const res = await list({ q: 'junior' }).expect(200);
    // Two title matches outrank the description-only match.
    expect(titles(res).slice(0, 2).sort()).toEqual([
      'Junior Backend Developer',
      'Junior QA Engineer',
    ]);
    expect(titles(res)[2]).toBe('Cloud Engineer');
  });

  it('q can be combined with sort=newest', async () => {
    const res = await list({ q: 'junior', sort: 'newest' }).expect(200);
    expect(titles(res)).toEqual([
      'Cloud Engineer',
      'Junior QA Engineer',
      'Junior Backend Developer',
    ]);
  });

  it.each<[string, Record<string, string | number>, RegExp]>([
    ['limit above the max', { limit: 500 }, /limit must not be greater than 100/],
    ['page 0', { page: 0 }, /page must not be less than 1/],
    ['unknown parameter', { foo: 'bar' }, /property foo should not exist/],
    ['remote not a boolean', { remote: 'maybe' }, /remote must be true or false/],
    ['bad status', { status: 'deleted' }, /status must be one of/],
    ['bad date', { seenAfter: 'yesterday' }, /seenAfter must be an ISO 8601 date/],
    ['relevance without q', { sort: 'relevance' }, /requires a q search/],
  ])('rejects %s → 400', async (_case, query, message) => {
    const res = await list(query).expect(400);
    expect(JSON.stringify(res.body.message)).toMatch(message);
  });

  describe('GET /api/jobs/:id', () => {
    it('returns the full job with its description', async () => {
      const [first] = (await list({ q: 'backend' }).expect(200)).body.items as JobListItem[];
      const res = await http()
        .get(`/api/jobs/${first!.id}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(res.body as JobDetail).toMatchObject({
        id: first!.id,
        title: 'Junior Backend Developer',
        description: 'Node.js and MongoDB. 0-2 years.',
      });
    });

    it('unknown id → 404', async () => {
      const res = await http()
        .get('/api/jobs/6750f1c2e4b0a1b2c3d4e5f6')
        .set('Authorization', `Bearer ${token}`)
        .expect(404);
      expect(res.body.message).toBe('Job not found');
    });

    it('malformed id → 400', async () => {
      await http().get('/api/jobs/not-an-id').set('Authorization', `Bearer ${token}`).expect(400);
    });

    it('requires a token → 401', async () => {
      await http().get('/api/jobs/6750f1c2e4b0a1b2c3d4e5f6').expect(401);
    });
  });
});
