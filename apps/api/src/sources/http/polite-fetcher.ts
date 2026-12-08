import { RobotsRules } from './robots';

export interface PoliteFetcherOptions {
  userAgent: string;
  /** Minimum gap between two requests to the same host. */
  delayMs: number;
  timeoutMs?: number;
  maxBytes?: number;
  /** How long a host's robots.txt is trusted before being re-read. */
  robotsTtlMs?: number;
  /** Injected in tests. */
  fetchFn?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

export interface FetchedPage {
  /** Final URL after redirects. */
  url: string;
  html: string;
}

/** A page could not be fetched; the message is safe to store in the run log. */
export class PageFetchError extends Error {
  override name = 'PageFetchError';
}

const DEFAULT_TIMEOUT_MS = 20_000;
const DEFAULT_MAX_BYTES = 5 * 1024 * 1024;
const DEFAULT_ROBOTS_TTL_MS = 60 * 60 * 1000;

/**
 * Fetches public HTML pages the polite way: a descriptive User-Agent, robots.txt respected,
 * one request per host per `delayMs`, and hard limits on time, size and content type.
 */
export class PoliteFetcher {
  private readonly robots = new Map<string, { rules: RobotsRules; expiresAt: number }>();
  private readonly lastRequestAt = new Map<string, number>();
  private readonly fetchFn: typeof fetch;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly now: () => number;

  constructor(private readonly options: PoliteFetcherOptions) {
    this.fetchFn = options.fetchFn ?? fetch;
    this.sleep = options.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.now = options.now ?? Date.now;
  }

  async fetchHtml(rawUrl: string): Promise<FetchedPage> {
    const url = new URL(rawUrl);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      throw new PageFetchError(`Unsupported URL: ${rawUrl}`);
    }
    const rules = await this.robotsFor(url);
    if (!rules.isAllowed(this.options.userAgent, url.pathname + url.search)) {
      throw new PageFetchError(`robots.txt disallows ${url.pathname}`);
    }

    const res = await this.request(url, 'text/html,application/xhtml+xml');
    if (!res.ok) throw new PageFetchError(`HTTP ${res.status} from ${url.host}`);
    const type = res.headers.get('content-type') ?? '';
    if (!/text\/html|application\/xhtml\+xml/i.test(type)) {
      throw new PageFetchError(`Expected HTML but got "${type || 'no content type'}"`);
    }
    return { url: res.url || url.toString(), html: await this.readLimited(res) };
  }

  private async robotsFor(url: URL): Promise<RobotsRules> {
    const cached = this.robots.get(url.origin);
    if (cached && cached.expiresAt > this.now()) return cached.rules;

    let rules: RobotsRules;
    const res = await this.request(new URL('/robots.txt', url.origin), 'text/plain');
    if (res.ok) {
      rules = RobotsRules.parse(await this.readLimited(res));
    } else if (res.status >= 400 && res.status < 500) {
      // RFC 9309: an unavailable robots.txt (4xx) means no restrictions.
      rules = RobotsRules.allowAll();
    } else {
      // A server error: we can't know the rules, so we don't crawl.
      throw new PageFetchError(`robots.txt unavailable (HTTP ${res.status}) on ${url.host}`);
    }
    this.robots.set(url.origin, {
      rules,
      expiresAt: this.now() + (this.options.robotsTtlMs ?? DEFAULT_ROBOTS_TTL_MS),
    });
    return rules;
  }

  private async request(url: URL, accept: string): Promise<Response> {
    await this.waitForHost(url.host);
    try {
      return await this.fetchFn(url, {
        headers: { 'user-agent': this.options.userAgent, accept },
        redirect: 'follow',
        signal: AbortSignal.timeout(this.options.timeoutMs ?? DEFAULT_TIMEOUT_MS),
      });
    } catch (error) {
      const reason = (error as Error).name === 'TimeoutError' ? 'timed out' : 'network error';
      throw new PageFetchError(`Request to ${url.host} ${reason}`);
    }
  }

  private async waitForHost(host: string): Promise<void> {
    const last = this.lastRequestAt.get(host);
    if (last !== undefined) {
      const wait = last + this.options.delayMs - this.now();
      if (wait > 0) await this.sleep(wait);
    }
    this.lastRequestAt.set(host, this.now());
  }

  private async readLimited(res: Response): Promise<string> {
    const max = this.options.maxBytes ?? DEFAULT_MAX_BYTES;
    const declared = Number(res.headers.get('content-length'));
    if (declared > max) throw new PageFetchError(`Page is larger than ${max} bytes`);
    if (!res.body) return '';

    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > max) {
        await reader.cancel();
        throw new PageFetchError(`Page is larger than ${max} bytes`);
      }
      chunks.push(value);
    }
    return Buffer.concat(chunks).toString('utf8');
  }
}
