import Anthropic from '@anthropic-ai/sdk';
import type { LlmUsage } from '@jobradar/shared';
import { buildUserMessage, EXTRACTION_SCHEMA, EXTRACTION_SYSTEM_PROMPT } from './extraction-prompt';

export interface ExtractionInput {
  company: string;
  pageUrl: string;
  /** Reduced page text (or one chunk of it) with `[L<id>]` link markers. */
  text: string;
  part: { index: number; total: number };
}

export interface ExtractionOutput {
  /** Parsed JSON as the model returned it; validated by the caller. */
  output: unknown;
  usage: LlmUsage;
}

/** Reads jobs out of a reduced career page. Mocked in tests; Claude in production. */
export interface JobExtractor {
  readonly model: string;
  extract(input: ExtractionInput): Promise<ExtractionOutput>;
}

export const JOB_EXTRACTOR = Symbol('JOB_EXTRACTOR');

/** The extraction failed; the message is safe to store in the run log. */
export class ExtractionError extends Error {
  override name = 'ExtractionError';
}

/** Models that accept the server-side refusal fallback (`fallbacks: "default"`). */
const SERVER_FALLBACK_MODELS = new Set([
  'claude-opus-5-5',
  'claude-opus-5',
  'claude-sonnet-5-5',
  'claude-fable-5-2',
  'claude-fable-5-1',
]);

const MAX_OUTPUT_TOKENS = 64_000;

export class ClaudeJobExtractor implements JobExtractor {
  constructor(
    private readonly apiKey: string | undefined,
    readonly model: string,
    /** Injected in tests. */
    private client: Anthropic | null = null,
  ) {}

  async extract({
    company,
    pageUrl,
    text: pageText,
    part,
  }: ExtractionInput): Promise<ExtractionOutput> {
    const client = this.getClient();
    const fallback = SERVER_FALLBACK_MODELS.has(this.model);

    let message: Anthropic.Beta.BetaMessage;
    try {
      // Streaming: a page with hundreds of jobs can produce a long answer.
      message = await client.beta.messages
        .stream({
          model: this.model,
          max_tokens: MAX_OUTPUT_TOKENS,
          // Extraction is simple: low effort keeps it fast and cheap.
          output_config: {
            effort: 'low',
            format: { type: 'json_schema', schema: EXTRACTION_SCHEMA },
          },
          ...(fallback
            ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const }
            : {}),
          system: EXTRACTION_SYSTEM_PROMPT,
          messages: [{ role: 'user', content: buildUserMessage(company, pageUrl, pageText, part) }],
        })
        .finalMessage();
    } catch (error) {
      throw new ExtractionError(describeApiError(error));
    }

    if (message.stop_reason === 'refusal') {
      throw new ExtractionError('The AI declined to process this page');
    }
    if (message.stop_reason === 'max_tokens') {
      throw new ExtractionError('AI output was cut off (too many jobs on one page)');
    }

    const text = message.content
      .flatMap((block) => (block.type === 'text' ? [block.text] : []))
      .join('');
    let output: unknown;
    try {
      output = JSON.parse(text);
    } catch {
      throw new ExtractionError('AI output was not valid JSON');
    }

    return {
      output,
      usage: {
        model: message.model,
        inputTokens: message.usage.input_tokens,
        outputTokens: message.usage.output_tokens,
        cacheReadTokens: message.usage.cache_read_input_tokens ?? 0,
      },
    };
  }

  private getClient(): Anthropic {
    if (this.client) return this.client;
    if (!this.apiKey) throw new ExtractionError('ANTHROPIC_API_KEY is not set');
    this.client = new Anthropic({ apiKey: this.apiKey });
    return this.client;
  }
}

function describeApiError(error: unknown): string {
  if (error instanceof Anthropic.AuthenticationError) return 'ANTHROPIC_API_KEY was rejected';
  if (error instanceof Anthropic.RateLimitError) return 'AI rate limit reached, try again later';
  if (error instanceof Anthropic.APIConnectionError) return 'Could not reach the AI service';
  if (error instanceof Anthropic.APIError) return `AI request failed (HTTP ${error.status ?? '?'})`;
  return 'AI request failed';
}
