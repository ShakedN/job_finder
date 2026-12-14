import { ApiError, FinishReason, type GenerateContentResponse } from '@google/genai';
import { GeminiJobExtractor, type GeminiClient } from './gemini-job-extractor';
import { ExtractionError } from './llm-job-extractor';

const input = {
  company: 'Co',
  pageUrl: 'https://co.example/careers',
  text: '[L1] Junior Developer · Tel Aviv',
  part: { index: 1, total: 1 },
};

function fakeClient(response: Partial<GenerateContentResponse> | Error) {
  const generateContent = jest.fn((_params: Record<string, unknown>) =>
    response instanceof Error
      ? Promise.reject(response)
      : Promise.resolve(response as GenerateContentResponse),
  );
  const client = { models: { generateContent } } as unknown as GeminiClient;
  return { client, generateContent };
}

const reply = (
  text: string,
  finishReason: FinishReason = FinishReason.STOP,
): Partial<GenerateContentResponse> => ({
  modelVersion: 'gemini-3-flash',
  candidates: [
    {
      finishReason,
      content: { role: 'model', parts: [{ text: 'thinking…', thought: true }, { text }] },
    },
  ],
  usageMetadata: { promptTokenCount: 1200, candidatesTokenCount: 80, thoughtsTokenCount: 20 },
});

describe('GeminiJobExtractor', () => {
  it('fails clearly without an API key', async () => {
    await expect(
      new GeminiJobExtractor(undefined, 'gemini-3.5-flash').extract(input),
    ).rejects.toThrow('GEMINI_API_KEY is not set');
  });

  it('sends the page with a JSON schema and returns parsed output plus usage', async () => {
    const { client, generateContent } = fakeClient(reply('{"jobs":[]}'));
    const res = await new GeminiJobExtractor('k', 'gemini-3.5-flash', client).extract(input);

    expect(res).toEqual({
      output: { jobs: [] },
      usage: { model: 'gemini-3-flash', inputTokens: 1200, outputTokens: 100, cacheReadTokens: 0 },
    });
    const params = generateContent.mock.calls[0]![0];
    expect(params).toMatchObject({
      model: 'gemini-3.5-flash',
      config: {
        responseMimeType: 'application/json',
        responseJsonSchema: expect.objectContaining({ type: 'object' }) as unknown,
        httpOptions: { retryOptions: expect.objectContaining({ attempts: 4 }) as unknown },
      },
    });
    expect(params.contents).toContain('[L1] Junior Developer');
  });

  it.each([
    [FinishReason.MAX_TOKENS, 'cut off'],
    [FinishReason.SAFETY, 'declined'],
    [FinishReason.RECITATION, 'declined'],
  ])('treats finish reason %s as a failure', async (reason, msg) => {
    const { client } = fakeClient(reply('{"jobs":[', reason));
    await expect(new GeminiJobExtractor('k', 'm', client).extract(input)).rejects.toThrow(msg);
  });

  it('treats a blocked prompt as a failure', async () => {
    const { client } = fakeClient({
      promptFeedback: { blockReason: 'SAFETY' as never },
      candidates: [],
    });
    await expect(new GeminiJobExtractor('k', 'm', client).extract(input)).rejects.toThrow(
      'declined',
    );
  });

  it('rejects non-JSON output', async () => {
    const { client } = fakeClient(reply('sorry'));
    await expect(new GeminiJobExtractor('k', 'm', client).extract(input)).rejects.toThrow(
      'not valid JSON',
    );
  });

  it.each([
    [400, 'API key not valid. Please pass a valid API key.', 'GEMINI_API_KEY was rejected'],
    [403, 'denied', 'GEMINI_API_KEY was rejected'],
    [404, 'models/x is not found', 'GEMINI_MODEL was not found'],
    [429, 'quota exceeded for project 123', 'AI rate limit reached, try again later'],
    [500, 'internal at host 10.0.0.1', 'AI request failed (HTTP 500)'],
  ])('maps HTTP %i to a safe message', async (status, raw, expected) => {
    const { client } = fakeClient(new ApiError({ status, message: raw }));
    const err = await new GeminiJobExtractor('k', 'm', client)
      .extract(input)
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ExtractionError);
    expect((err as Error).message).toBe(expected);
  });

  it('wraps unknown errors without leaking details', async () => {
    const { client } = fakeClient(new Error('socket hang up at 10.0.0.1'));
    const err = await new GeminiJobExtractor('k', 'm', client)
      .extract(input)
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ExtractionError);
    expect((err as Error).message).toBe('AI request failed');
  });
});
