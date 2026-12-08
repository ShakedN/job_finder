import { createHash } from 'node:crypto';
import type { LlmUsage } from '@jobradar/shared';
import { splitForExtraction } from '../ai/chunker';
import { validateExtraction } from '../ai/extraction-validator';
import { PROMPT_VERSION } from '../ai/extraction-prompt';
import { reduceHtml } from '../ai/html-reducer';
import { ExtractionError, type JobExtractor } from '../ai/llm-job-extractor';
import type { ExtractionCache } from '../source.schema';
import type { SourceFetchResult, SourceProvider } from '../source.interface';

export interface AiCareerPageSource {
  id: string;
  company: string;
  url: string;
}

export interface AiCareerPageDeps {
  fetcher: { fetchHtml(url: string): Promise<{ url: string; html: string }> };
  extractor: JobExtractor;
  cache: {
    getExtractionCache(sourceId: string): Promise<ExtractionCache | null>;
    setExtractionCache(sourceId: string, cache: ExtractionCache): Promise<void>;
  };
  /** Reduced pages above this size fail instead of being silently truncated. */
  maxPageChars: number;
  /** Larger pages are extracted in several AI calls of at most this many characters. */
  chunkChars?: number;
}

export const DEFAULT_CHUNK_CHARS = 120_000;

/**
 * Reads one company's career page with AI: fetch politely → reduce to text + numbered links →
 * reuse the last extraction if nothing changed → otherwise ask the AI → validate.
 */
export class AiCareerPageProvider implements SourceProvider {
  readonly id: string;
  readonly name: string;

  constructor(
    private readonly source: AiCareerPageSource,
    private readonly deps: AiCareerPageDeps,
  ) {
    this.id = source.id;
    this.name = `${source.company} careers page`;
  }

  async fetchJobs(): Promise<SourceFetchResult> {
    const { fetcher, extractor, cache, maxPageChars } = this.deps;
    const fetched = await fetcher.fetchHtml(this.source.url);
    const page = reduceHtml(fetched.html, fetched.url);

    if (page.text.length > maxPageChars) {
      throw new ExtractionError(
        `Page too large for AI extraction (${page.text.length} > ${maxPageChars} characters)`,
      );
    }
    if (page.links.length === 0) {
      throw new ExtractionError('Page has no links; it may need JavaScript to render');
    }

    const key = createHash('sha256')
      .update(`${page.contentHash}|${extractor.model}|v${PROMPT_VERSION}`)
      .digest('hex');
    const cached = await cache.getExtractionCache(this.id);
    if (cached?.key === key) {
      return {
        jobs: cached.jobs,
        invalid: cached.invalid,
        dropped: cached.dropped,
        aiCacheHit: true,
      };
    }

    const chunks = splitForExtraction(page.text, this.deps.chunkChars ?? DEFAULT_CHUNK_CHARS);
    const items: unknown[] = [];
    let usage: LlmUsage | undefined;
    for (const [i, text] of chunks.entries()) {
      const res = await extractor.extract({
        company: this.source.company,
        pageUrl: fetched.url,
        text,
        part: { index: i + 1, total: chunks.length },
      });
      const jobs = (res.output as { jobs?: unknown } | null)?.jobs;
      if (!Array.isArray(jobs)) throw new ExtractionError('AI output has no jobs array');
      items.push(...(jobs as unknown[]));
      usage = usage
        ? {
            model: usage.model,
            inputTokens: usage.inputTokens + res.usage.inputTokens,
            outputTokens: usage.outputTokens + res.usage.outputTokens,
            cacheReadTokens: usage.cacheReadTokens + res.usage.cacheReadTokens,
          }
        : res.usage;
    }
    const validated = validateExtraction({ jobs: items }, page.links, this.source.company);
    const warnings =
      chunks.length > 1 ? [`Large page: extracted in ${chunks.length} parts`] : undefined;

    await cache.setExtractionCache(this.id, {
      key,
      jobs: validated.jobs,
      invalid: validated.invalid,
      dropped: validated.dropped,
      extractedAt: new Date(),
    });
    return { ...validated, aiCacheHit: false, llm: usage, warnings };
  }
}
