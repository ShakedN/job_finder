export const IngestionRunStatus = {
  Running: 'running',
  Success: 'success',
  Failed: 'failed',
} as const;
export type IngestionRunStatus = (typeof IngestionRunStatus)[keyof typeof IngestionRunStatus];

export const IngestionTrigger = {
  Manual: 'manual',
  Cli: 'cli',
  Cron: 'cron',
} as const;
export type IngestionTrigger = (typeof IngestionTrigger)[keyof typeof IngestionTrigger];

export const SourceKind = {
  AiCareerPage: 'ai-career-page',
  Builtin: 'builtin',
} as const;
export type SourceKind = (typeof SourceKind)[keyof typeof SourceKind];

export interface IngestionCounts {
  fetched: number;
  new: number;
  updated: number;
  unchanged: number;
  closed: number;
  /** Rejected by validation (missing title, bad URL, …). */
  invalid: number;
  /** AI-extracted jobs whose link did not exist on the page. */
  dropped: number;
}

export interface LlmUsage {
  model: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
}

/** One source's part of an ingestion batch. */
export interface IngestionRun {
  id: string;
  batchId: string;
  sourceId: string;
  trigger: IngestionTrigger;
  status: IngestionRunStatus;
  /** ISO 8601. */
  startedAt: string;
  finishedAt: string | null;
  counts: IngestionCounts;
  /** True when the page was unchanged and the previous AI extraction was reused. */
  aiCacheHit: boolean;
  llm: LlmUsage | null;
  warnings: string[];
  error: string | null;
}

export interface SourceSummary {
  id: string;
  kind: SourceKind;
  name: string;
  company: string | null;
  url: string | null;
  enabled: boolean;
  lastRun: Pick<IngestionRun, 'id' | 'status' | 'startedAt' | 'finishedAt' | 'counts'> | null;
}

export interface IngestRequest {
  /** Defaults to every enabled source. */
  sourceIds?: string[];
}

export interface IngestResponse {
  batchId: string;
  sourceIds: string[];
}
