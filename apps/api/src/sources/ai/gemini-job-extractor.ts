import {
  ApiError,
  FinishReason,
  GoogleGenAI,
  ThinkingLevel,
  type GenerateContentParameters,
  type GenerateContentResponse,
} from '@google/genai';
import { buildUserMessage, EXTRACTION_SCHEMA, EXTRACTION_SYSTEM_PROMPT } from './extraction-prompt';
import {
  ExtractionError,
  type ExtractionInput,
  type ExtractionOutput,
  type JobExtractor,
} from './llm-job-extractor';

/** The part of the SDK client we use; a fake is injected in tests. */
export interface GeminiClient {
  models: {
    generateContent(params: GenerateContentParameters): Promise<GenerateContentResponse>;
  };
}

const MAX_OUTPUT_TOKENS = 65_536;
const REQUEST_TIMEOUT_MS = 5 * 60_000;

/**
 * Retries on 408/429/5xx (the SDK's defaults). The free tier allows only a few requests per
 * minute, so back off generously before giving up.
 */
const RETRY_OPTIONS = { attempts: 4, initialDelay: 15, maxDelay: 60 };

/** Finish reasons that mean the model stopped because of a content policy. */
const BLOCKED_FINISH_REASONS = new Set<string>([
  FinishReason.SAFETY,
  FinishReason.RECITATION,
  FinishReason.BLOCKLIST,
  FinishReason.PROHIBITED_CONTENT,
  FinishReason.SPII,
]);

/** Gemini alternative to Claude, selected with `LLM_PROVIDER=gemini`. */
export class GeminiJobExtractor implements JobExtractor {
  constructor(
    private readonly apiKey: string | undefined,
    readonly model: string,
    /** Injected in tests. */
    private client: GeminiClient | null = null,
  ) {}

  async extract({
    company,
    pageUrl,
    text: pageText,
    part,
  }: ExtractionInput): Promise<ExtractionOutput> {
    const client = this.getClient();

    let response: GenerateContentResponse;
    try {
      response = await client.models.generateContent({
        model: this.model,
        contents: buildUserMessage(company, pageUrl, pageText, part),
        config: {
          systemInstruction: EXTRACTION_SYSTEM_PROMPT,
          responseMimeType: 'application/json',
          responseJsonSchema: EXTRACTION_SCHEMA,
          maxOutputTokens: MAX_OUTPUT_TOKENS,
          // Extraction is simple: little thinking keeps it fast and within free-tier limits.
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          httpOptions: { timeout: REQUEST_TIMEOUT_MS, retryOptions: RETRY_OPTIONS },
        },
      });
    } catch (error) {
      throw new ExtractionError(describeApiError(error));
    }

    if (response.promptFeedback?.blockReason) {
      throw new ExtractionError('The AI declined to process this page');
    }
    const candidate = response.candidates?.[0];
    const finishReason = candidate?.finishReason;
    if (finishReason === FinishReason.MAX_TOKENS) {
      throw new ExtractionError('AI output was cut off (too many jobs on one page)');
    }
    if (finishReason && BLOCKED_FINISH_REASONS.has(finishReason)) {
      throw new ExtractionError('The AI declined to process this page');
    }

    // Join the answer parts ourselves, skipping the model's thought summaries.
    const text = (candidate?.content?.parts ?? [])
      .flatMap((p) => (typeof p.text === 'string' && !p.thought ? [p.text] : []))
      .join('');
    let output: unknown;
    try {
      output = JSON.parse(text);
    } catch {
      throw new ExtractionError('AI output was not valid JSON');
    }

    const usage = response.usageMetadata;
    return {
      output,
      usage: {
        model: response.modelVersion ?? this.model,
        inputTokens: usage?.promptTokenCount ?? 0,
        // Thinking tokens are billed as output.
        outputTokens: (usage?.candidatesTokenCount ?? 0) + (usage?.thoughtsTokenCount ?? 0),
        cacheReadTokens: usage?.cachedContentTokenCount ?? 0,
      },
    };
  }

  private getClient(): GeminiClient {
    if (this.client) return this.client;
    if (!this.apiKey) throw new ExtractionError('GEMINI_API_KEY is not set');
    this.client = new GoogleGenAI({ apiKey: this.apiKey });
    return this.client;
  }
}

function describeApiError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 400 && /api key/i.test(error.message)) {
      return 'GEMINI_API_KEY was rejected';
    }
    if (error.status === 401 || error.status === 403) return 'GEMINI_API_KEY was rejected';
    if (error.status === 404) return 'GEMINI_MODEL was not found';
    if (error.status === 429) return 'AI rate limit reached, try again later';
    return `AI request failed (HTTP ${error.status})`;
  }
  if (error instanceof TypeError) return 'Could not reach the AI service';
  return 'AI request failed';
}
