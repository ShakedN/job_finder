import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ExtractionError, type JobExtractor } from '../ai/llm-job-extractor';
import { PageFetchError } from '../http/polite-fetcher';
import type { ExtractionCache } from '../source.schema';
import { AiCareerPageProvider, type AiCareerPageDeps } from './ai-career-page.provider';

const PAGE_URL = 'https://careers.acme.example/';
const html = readFileSync(
  join(__dirname, '../../../test/fixtures/career-pages/acme-careers.html'),
  'utf8',
);

const usage = { model: 'test-model', inputTokens: 900, outputTokens: 60, cacheReadTokens: 0 };

/** Pretends to be the AI: finds the jobs by link text, like a well-behaved model would. */
function fakeExtractor(): jest.Mocked<JobExtractor> {
  return {
    model: 'test-model',
    extract: jest.fn(({ text }) => {
      const id = (title: string) =>
        Number(new RegExp(`\\[L(\\d+)\\] ${title.replace(/[()]/g, '\\$&')}`).exec(text)![1]);
      return Promise.resolve({
        usage,
        output: {
          jobs: [
            {
              linkId: id('Junior Backend Developer'),
              title: 'Junior Backend Developer',
              location: 'Tel Aviv, Israel',
              department: 'R&D',
              isRemote: false,
              description: null,
            },
            {
              linkId: id('QA Automation (Graduate)'),
              title: 'QA Automation (Graduate)',
              location: 'Israel',
              department: 'Quality',
              isRemote: true,
              description: null,
            },
            {
              linkId: 999,
              title: 'Invented Job',
              location: null,
              department: null,
              isRemote: null,
              description: null,
            },
          ],
        },
      });
    }),
  };
}

function setup(over: Partial<AiCareerPageDeps> = {}) {
  let stored: ExtractionCache | null = null;
  const deps: AiCareerPageDeps = {
    fetcher: { fetchHtml: jest.fn().mockResolvedValue({ url: PAGE_URL, html }) },
    extractor: fakeExtractor(),
    cache: {
      getExtractionCache: jest.fn(() => Promise.resolve(stored)),
      setExtractionCache: jest.fn((_id: string, c: ExtractionCache) => {
        stored = c;
        return Promise.resolve();
      }),
    },
    maxPageChars: 100_000,
    ...over,
  };
  const provider = new AiCareerPageProvider(
    { id: 'ai:acme', company: 'Acme Robotics', url: PAGE_URL },
    deps,
  );
  return { provider, deps };
}

describe('AiCareerPageProvider', () => {
  it('extracts jobs with real page links and drops invented ones', async () => {
    const { provider } = setup();
    const res = await provider.fetchJobs();
    expect(provider.id).toBe('ai:acme');
    expect(res.aiCacheHit).toBe(false);
    expect(res.llm).toEqual(usage);
    expect(res.dropped).toBe(1);
    expect(res.jobs).toEqual([
      expect.objectContaining({
        title: 'Junior Backend Developer',
        company: 'Acme Robotics',
        url: 'https://careers.acme.example/jobs/junior-backend-developer/1001?utm_source=site',
      }),
      expect.objectContaining({ title: 'QA Automation (Graduate)', isRemote: true }),
    ]);
  });

  it('reuses the last extraction when the page is unchanged (no AI call)', async () => {
    const { provider, deps } = setup();
    const first = await provider.fetchJobs();
    const second = await provider.fetchJobs();
    expect(deps.extractor.extract).toHaveBeenCalledTimes(1);
    expect(second).toEqual({ jobs: first.jobs, invalid: 0, dropped: 1, aiCacheHit: true });
  });

  it('re-extracts when the page changes', async () => {
    const { provider, deps } = setup();
    await provider.fetchJobs();
    (deps.fetcher.fetchHtml as jest.Mock).mockResolvedValue({
      url: PAGE_URL,
      html: html.replace('Frontend Engineer', 'Frontend Developer'),
    });
    await provider.fetchJobs();
    expect(deps.extractor.extract).toHaveBeenCalledTimes(2);
  });

  it('extracts large pages in parts, merging jobs and summing token usage', async () => {
    const extractor: jest.Mocked<JobExtractor> = {
      model: 'test-model',
      extract: jest.fn(({ text }) =>
        Promise.resolve({
          usage,
          output: {
            jobs: [...text.matchAll(/\[L(\d+)\] ([^\n[]+)/g)]
              .filter((m) => /Developer|Engineer|QA/.test(m[2]!))
              .map((m) => ({ linkId: Number(m[1]), title: m[2]!.trim() })),
          },
        }),
      ),
    };
    const { provider } = setup({ extractor, chunkChars: 120 });
    const res = await provider.fetchJobs();
    const calls = extractor.extract.mock.calls.length;
    expect(calls).toBeGreaterThan(1);
    expect(extractor.extract.mock.calls[0]![0].part).toEqual({ index: 1, total: calls });
    expect(res.jobs.map((j) => j.title)).toEqual([
      'Junior Backend Developer',
      'Frontend Engineer',
      'QA Automation (Graduate)',
      'Senior Data Engineer',
    ]);
    expect(res.llm).toEqual({ ...usage, inputTokens: 900 * calls, outputTokens: 60 * calls });
    expect(res.warnings).toEqual([`Large page: extracted in ${calls} parts`]);
  });

  it('fails on pages that are too large instead of truncating them', async () => {
    const { provider, deps } = setup({ maxPageChars: 50 });
    await expect(provider.fetchJobs()).rejects.toThrow('Page too large');
    expect(deps.extractor.extract).not.toHaveBeenCalled();
  });

  it('fails on pages without links (JavaScript-rendered)', async () => {
    const { provider } = setup({
      fetcher: {
        fetchHtml: jest.fn().mockResolvedValue({ url: PAGE_URL, html: '<div id="app"></div>' }),
      },
    });
    await expect(provider.fetchJobs()).rejects.toThrow('no links');
  });

  it('passes fetch and AI errors through and caches nothing', async () => {
    const blocked = setup({
      fetcher: {
        fetchHtml: jest.fn().mockRejectedValue(new PageFetchError('robots.txt disallows /')),
      },
    });
    await expect(blocked.provider.fetchJobs()).rejects.toThrow('robots.txt disallows');

    const extractor = fakeExtractor();
    extractor.extract.mockRejectedValue(new ExtractionError('ANTHROPIC_API_KEY is not set'));
    const noKey = setup({ extractor });
    await expect(noKey.provider.fetchJobs()).rejects.toThrow('ANTHROPIC_API_KEY is not set');
    expect(noKey.deps.cache.setExtractionCache).not.toHaveBeenCalled();
  });

  it('turns malformed AI output into an ExtractionError', async () => {
    const extractor = fakeExtractor();
    extractor.extract.mockResolvedValue({ output: { nope: true }, usage });
    const { provider } = setup({ extractor });
    await expect(provider.fetchJobs()).rejects.toBeInstanceOf(ExtractionError);
  });
});
