import { LlmProvider, NodeEnv, validateEnv } from './env.validation';

describe('validateEnv', () => {
  const valid = {
    MONGO_URI: 'mongodb://localhost:27017/jobradar',
    JWT_SECRET: 'x'.repeat(32),
  };

  it('applies defaults and converts types', () => {
    const env = validateEnv({ ...valid, API_PORT: '4000', THROTTLE_LOGIN_LIMIT: '10' });
    expect(env.API_PORT).toBe(4000);
    expect(env.THROTTLE_LOGIN_LIMIT).toBe(10);
    expect(env.NODE_ENV).toBe(NodeEnv.Development);
    expect(env.CORS_ORIGIN).toBe('http://localhost:5173');
    expect(env.JWT_EXPIRES_IN).toBe('1h');
    expect(env.ANTHROPIC_API_KEY).toBeUndefined();
    expect(env.ANTHROPIC_MODEL).toBe('claude-opus-5-5');
    expect(env.LLM_PROVIDER).toBe(LlmProvider.Anthropic);
    expect(env.GEMINI_API_KEY).toBeUndefined();
    expect(env.GEMINI_MODEL).toBe('gemini-3.5-flash');
    expect(env.SCRAPER_USER_AGENT).toMatch(/^JobRadarBot\//);
    expect(env.INGEST_REQUEST_DELAY_MS).toBe(2000);
    expect(env.AI_MAX_PAGE_CHARS).toBe(1_000_000);
  });

  it('accepts ingestion settings and rejects a negative delay', () => {
    const env = validateEnv({ ...valid, ANTHROPIC_API_KEY: 'k', INGEST_REQUEST_DELAY_MS: '500' });
    expect(env.ANTHROPIC_API_KEY).toBe('k');
    expect(env.INGEST_REQUEST_DELAY_MS).toBe(500);
    expect(() => validateEnv({ ...valid, INGEST_REQUEST_DELAY_MS: '-1' })).toThrow(
      /INGEST_REQUEST_DELAY_MS/,
    );
  });

  it('accepts gemini as the AI provider and rejects unknown providers', () => {
    expect(validateEnv({ ...valid, LLM_PROVIDER: 'gemini' }).LLM_PROVIDER).toBe(LlmProvider.Gemini);
    expect(() => validateEnv({ ...valid, LLM_PROVIDER: 'openai' })).toThrow(/LLM_PROVIDER/);
  });

  it('accepts mongodb+srv URIs', () => {
    expect(() =>
      validateEnv({ ...valid, MONGO_URI: 'mongodb+srv://user:pw@cluster.example.net/db' }),
    ).not.toThrow();
  });

  it('rejects a missing MONGO_URI', () => {
    expect(() => validateEnv({ JWT_SECRET: valid.JWT_SECRET })).toThrow(/MONGO_URI/);
  });

  it('rejects a non-mongo MONGO_URI', () => {
    expect(() => validateEnv({ ...valid, MONGO_URI: 'postgres://localhost/db' })).toThrow(
      /MONGO_URI/,
    );
  });

  it.each(['0', '70000', 'abc'])('rejects API_PORT=%s', (port) => {
    expect(() => validateEnv({ ...valid, API_PORT: port })).toThrow(/API_PORT/);
  });

  it('rejects an unknown NODE_ENV', () => {
    expect(() => validateEnv({ ...valid, NODE_ENV: 'staging' })).toThrow(/NODE_ENV/);
  });

  it('rejects a missing or short JWT_SECRET', () => {
    expect(() => validateEnv({ MONGO_URI: valid.MONGO_URI })).toThrow(/JWT_SECRET/);
    expect(() => validateEnv({ ...valid, JWT_SECRET: 'too-short' })).toThrow(/JWT_SECRET/);
  });

  it.each(['1 hour', '15', '0m', '1y'])('rejects JWT_EXPIRES_IN=%p', (value) => {
    expect(() => validateEnv({ ...valid, JWT_EXPIRES_IN: value })).toThrow(/JWT_EXPIRES_IN/);
  });

  it('rejects a zero throttle limit', () => {
    expect(() => validateEnv({ ...valid, THROTTLE_REGISTER_LIMIT: '0' })).toThrow(
      /THROTTLE_REGISTER_LIMIT/,
    );
  });
});
