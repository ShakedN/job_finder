import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { LlmProvider, type EnvironmentVariables } from '../config/env.validation';
import { GeminiJobExtractor } from './ai/gemini-job-extractor';
import { ClaudeJobExtractor, JOB_EXTRACTOR } from './ai/llm-job-extractor';
import { CAREER_PAGE_CONFIGS, CAREER_PAGES } from './career-pages.config';
import { PoliteFetcher } from './http/polite-fetcher';
import { SOURCE_PROVIDERS } from './source.interface';
import { SourceRegistry } from './source-registry';
import { Source, SourceSchema } from './source.schema';
import { SourcesService } from './sources.service';

type Config = ConfigService<EnvironmentVariables, true>;

@Module({
  imports: [MongooseModule.forFeature([{ name: Source.name, schema: SourceSchema }])],
  providers: [
    SourcesService,
    SourceRegistry,
    { provide: CAREER_PAGE_CONFIGS, useValue: CAREER_PAGES },
    // Class-based providers (Greenhouse, Comeet, …) are added here in M4.
    { provide: SOURCE_PROVIDERS, useValue: [] },
    {
      provide: PoliteFetcher,
      inject: [ConfigService],
      useFactory: (config: Config) =>
        new PoliteFetcher({
          userAgent: config.get('SCRAPER_USER_AGENT', { infer: true }),
          delayMs: config.get('INGEST_REQUEST_DELAY_MS', { infer: true }),
        }),
    },
    {
      provide: JOB_EXTRACTOR,
      inject: [ConfigService],
      useFactory: (config: Config) =>
        config.get('LLM_PROVIDER', { infer: true }) === LlmProvider.Gemini
          ? new GeminiJobExtractor(
              config.get('GEMINI_API_KEY', { infer: true }),
              config.get('GEMINI_MODEL', { infer: true }),
            )
          : new ClaudeJobExtractor(
              config.get('ANTHROPIC_API_KEY', { infer: true }),
              config.get('ANTHROPIC_MODEL', { infer: true }),
            ),
    },
  ],
  exports: [SourcesService, SourceRegistry],
})
export class SourcesModule {}
