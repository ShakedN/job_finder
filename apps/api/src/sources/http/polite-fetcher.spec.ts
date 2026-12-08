import { PageFetchError, PoliteFetcher } from './polite-fetcher';

const UA = 'JobRadarBot/0.1 (+https://github.com/ShakedN/job_finder)';

type Route = { status?: number; body?: string; type?: string };

function setup(routes: Record<string, Route>, extra: { maxBytes?: number } = {}) {
  let clock = 1_000_000;
  const sleeps: number[] = [];
  const calls: Array<{ url: string; headers: Record<string, string> }> = [];
  const fetchFn = jest.fn((input: URL | string, init?: RequestInit) => {
    const url = input.toString();
    calls.push({ url, headers: init?.headers as Record<string, string> });
    const route = routes[url] ?? { status: 404, body: 'not found', type: 'text/plain' };
    return Promise.resolve(
      new Response(route.body ?? '', {
        status: route.status ?? 200,
        headers: { 'content-type': route.type ?? 'text/html; charset=utf-8' },
      }),
    );
  });
  const fetcher = new PoliteFetcher({
    userAgent: UA,
    delayMs: 2000,
    maxBytes: extra.maxBytes,
    fetchFn: fetchFn as unknown as typeof fetch,
    sleep: (ms) => {
      sleeps.push(ms);
      clock += ms;
      return Promise.resolve();
    },
    now: () => clock,
  });
  return { fetcher, calls, sleeps, fetchFn };
}

describe('PoliteFetcher', () => {
  it('fetches HTML with our User-Agent after checking robots.txt', async () => {
    const { fetcher, calls } = setup({
      'https://co.example/robots.txt': {
        body: 'User-agent: *\nDisallow: /private',
        type: 'text/plain',
      },
      'https://co.example/careers': { body: '<h1>Jobs</h1>' },
    });
    const page = await fetcher.fetchHtml('https://co.example/careers');
    expect(page.html).toBe('<h1>Jobs</h1>');
    expect(calls.map((c) => c.url)).toEqual([
      'https://co.example/robots.txt',
      'https://co.example/careers',
    ]);
    expect(calls[1]!.headers['user-agent']).toBe(UA);
  });

  it('refuses pages disallowed by robots.txt', async () => {
    const { fetcher, calls } = setup({
      'https://co.example/robots.txt': {
        body: 'User-agent: *\nDisallow: /careers',
        type: 'text/plain',
      },
    });
    await expect(fetcher.fetchHtml('https://co.example/careers')).rejects.toThrow(
      'robots.txt disallows /careers',
    );
    expect(calls).toHaveLength(1);
  });

  it('treats a missing robots.txt as allow-all', async () => {
    const { fetcher } = setup({ 'https://co.example/jobs': { body: 'ok' } });
    await expect(fetcher.fetchHtml('https://co.example/jobs')).resolves.toMatchObject({
      html: 'ok',
    });
  });

  it('does not crawl when robots.txt returns a server error', async () => {
    const { fetcher } = setup({ 'https://co.example/robots.txt': { status: 503 } });
    await expect(fetcher.fetchHtml('https://co.example/jobs')).rejects.toThrow(PageFetchError);
  });

  it('caches robots.txt and waits between requests to the same host', async () => {
    const { fetcher, calls, sleeps } = setup({
      'https://co.example/a': { body: 'a' },
      'https://co.example/b': { body: 'b' },
    });
    await fetcher.fetchHtml('https://co.example/a');
    await fetcher.fetchHtml('https://co.example/b');
    expect(calls.filter((c) => c.url.endsWith('robots.txt'))).toHaveLength(1);
    expect(sleeps).toEqual([2000, 2000]);
  });

  it('rejects non-HTML responses, HTTP errors and oversized pages', async () => {
    const { fetcher } = setup(
      {
        'https://co.example/json': { body: '{}', type: 'application/json' },
        'https://co.example/gone': { status: 410, body: 'x' },
        'https://co.example/big': { body: 'x'.repeat(50) },
      },
      { maxBytes: 20 },
    );
    await expect(fetcher.fetchHtml('https://co.example/json')).rejects.toThrow('Expected HTML');
    await expect(fetcher.fetchHtml('https://co.example/gone')).rejects.toThrow('HTTP 410');
    await expect(fetcher.fetchHtml('https://co.example/big')).rejects.toThrow('larger than 20');
  });

  it('wraps network failures', async () => {
    const { fetcher, fetchFn } = setup({});
    fetchFn.mockRejectedValueOnce(new TypeError('fetch failed'));
    await expect(fetcher.fetchHtml('https://co.example/x')).rejects.toThrow('network error');
  });

  it('rejects non-http URLs', async () => {
    const { fetcher } = setup({});
    await expect(fetcher.fetchHtml('ftp://co.example/x')).rejects.toThrow('Unsupported URL');
  });
});
