import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnvironmentVariables } from '../config/env.validation';
import { JOB_EXTRACTOR, type JobExtractor } from './ai/llm-job-extractor';
import { PoliteFetcher } from './http/polite-fetcher';
import { AiCareerPageProvider } from './providers/ai-career-page.provider';
import { SOURCE_PROVIDERS, type SourceProvider } from './source.interface';
import { SourcesService } from './sources.service';

/** Every source ingestion can run: class-based providers plus one AI provider per career page. */
@Injectable()
export class SourceRegistry {
  constructor(
    @Inject(SOURCE_PROVIDERS) private readonly builtins: SourceProvider[],
    @Inject(JOB_EXTRACTOR) private readonly extractor: JobExtractor,
    private readonly fetcher: PoliteFetcher,
    private readonly sources: SourcesService,
    private readonly config: ConfigService<EnvironmentVariables, true>,
  ) {}

  /** Class-based providers (always enabled). */
  listBuiltins(): SourceProvider[] {
    return this.builtins;
  }

  /** Enabled sources, in a stable order. */
  async list(): Promise<SourceProvider[]> {
    const pages = await this.sources.findEnabledAiSources();
    const maxPageChars = this.config.get('AI_MAX_PAGE_CHARS', { infer: true });
    const ai = pages.map(
      (page) =>
        new AiCareerPageProvider(
          { id: page._id, company: page.company, url: page.url },
          { fetcher: this.fetcher, extractor: this.extractor, cache: this.sources, maxPageChars },
        ),
    );
    return [...this.builtins, ...ai];
  }
}
