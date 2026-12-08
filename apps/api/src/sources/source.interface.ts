import type { LlmUsage } from '@jobradar/shared';
import type { RawJob } from './raw-job';

/** What a source returns for one run. Only `jobs` is required. */
export interface SourceFetchResult {
  jobs: RawJob[];
  /** Items the source itself rejected before ingestion (e.g. invalid AI output). */
  invalid?: number;
  /** AI-extracted jobs whose link did not exist on the page. */
  dropped?: number;
  /** The page was unchanged and a previous extraction was reused. */
  aiCacheHit?: boolean;
  llm?: LlmUsage;
  warnings?: string[];
}

/**
 * A place jobs come from: an ATS API, a career page read by AI, seed data, …
 * Adding a company means adding one provider class or one config entry; ingestion stays as is.
 */
export interface SourceProvider {
  /** Stable id stored on every job (e.g. `ai:hibob`, `greenhouse:acme`). */
  readonly id: string;
  readonly name: string;
  fetchJobs(): Promise<SourceFetchResult>;
}

/** Multi-provider token: class-based providers (Greenhouse, Comeet, …) are listed here. */
export const SOURCE_PROVIDERS = Symbol('SOURCE_PROVIDERS');
