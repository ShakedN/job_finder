import type Anthropic from '@anthropic-ai/sdk';
import { ClaudeJobExtractor, ExtractionError } from './llm-job-extractor';
const input = {
  company: 'Co',
  pageUrl: 'https://co.example/careers',
  text: '[L1] Junior Developer · Tel Aviv',
  part: { index: 1, total: 1 },
};

function fakeClient(message: Partial<Anthropic.Beta.BetaMessage> | Error) {
  const stream = jest.fn((_params: Record<string, unknown>) => ({
    finalMessage: () =>
      message instanceof Error ? Promise.reject(message) : Promise.resolve(message),
  }));
  const client = { beta: { messages: { stream } } } as unknown as Anthropic;
  return { client, stream };
}

const reply = (text: string, stop_reason = 'end_turn'): Partial<Anthropic.Beta.BetaMessage> => ({
  model: 'claude-opus-5-5',
  stop_reason: stop_reason as Anthropic.Beta.BetaMessage['stop_reason'],
  content: [
    { type: 'thinking', thinking: '', signature: 's' },
    { type: 'text', text, citations: null },
  ],
  usage: {
    input_tokens: 1200,
    output_tokens: 80,
    cache_read_input_tokens: null,
  } as Anthropic.Beta.BetaUsage,
});

describe('ClaudeJobExtractor', () => {
  it('fails clearly without an API key', async () => {
    await expect(
      new ClaudeJobExtractor(undefined, 'claude-opus-5-5').extract(input),
    ).rejects.toThrow('ANTHROPIC_API_KEY is not set');
  });

  it('sends the page with a JSON schema and returns parsed output plus usage', async () => {
    const { client, stream } = fakeClient(reply('{"jobs":[]}'));
    const res = await new ClaudeJobExtractor('k', 'claude-opus-5-5', client).extract(input);

    expect(res).toEqual({
      output: { jobs: [] },
      usage: { model: 'claude-opus-5-5', inputTokens: 1200, outputTokens: 80, cacheReadTokens: 0 },
    });
    const params = stream.mock.calls[0]![0];
    expect(params).toMatchObject({
      model: 'claude-opus-5-5',
      output_config: { effort: 'low', format: { type: 'json_schema' } },
      fallbacks: 'default',
    });
    expect(JSON.stringify(params.messages)).toContain('[L1] Junior Developer');
  });

  it('only requests the server-side fallback on models that support it', async () => {
    const { client, stream } = fakeClient(reply('{"jobs":[]}'));
    await new ClaudeJobExtractor('k', 'claude-haiku-5-5', client).extract(input);
    expect(stream.mock.calls[0]![0]).not.toHaveProperty('fallbacks');
  });

  it.each([
    ['refusal', 'declined'],
    ['max_tokens', 'cut off'],
  ])('treats stop_reason %s as a failure', async (stop, msg) => {
    const { client } = fakeClient(reply('{"jobs":[', stop));
    await expect(new ClaudeJobExtractor('k', 'm', client).extract(input)).rejects.toThrow(msg);
  });

  it('rejects non-JSON output', async () => {
    const { client } = fakeClient(reply('sorry'));
    await expect(new ClaudeJobExtractor('k', 'm', client).extract(input)).rejects.toThrow(
      'not valid JSON',
    );
  });

  it('wraps API errors without leaking details', async () => {
    const { client } = fakeClient(new Error('socket hang up at 10.0.0.1'));
    const err = await new ClaudeJobExtractor('k', 'm', client)
      .extract(input)
      .catch((e: Error) => e);
    expect(err).toBeInstanceOf(ExtractionError);
    expect((err as Error).message).toBe('AI request failed');
  });
});
