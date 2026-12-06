import { NodeEnv, validateEnv } from './env.validation';

describe('validateEnv', () => {
  const valid = { MONGO_URI: 'mongodb://localhost:27017/jobradar' };

  it('applies defaults and converts types', () => {
    const env = validateEnv({ ...valid, API_PORT: '4000' });
    expect(env.API_PORT).toBe(4000);
    expect(env.NODE_ENV).toBe(NodeEnv.Development);
    expect(env.CORS_ORIGIN).toBe('http://localhost:5173');
  });

  it('accepts mongodb+srv URIs', () => {
    expect(() =>
      validateEnv({ MONGO_URI: 'mongodb+srv://user:pw@cluster.example.net/db' }),
    ).not.toThrow();
  });

  it('rejects a missing MONGO_URI', () => {
    expect(() => validateEnv({})).toThrow(/MONGO_URI/);
  });

  it('rejects a non-mongo MONGO_URI', () => {
    expect(() => validateEnv({ MONGO_URI: 'postgres://localhost/db' })).toThrow(/MONGO_URI/);
  });

  it.each(['0', '70000', 'abc'])('rejects API_PORT=%s', (port) => {
    expect(() => validateEnv({ ...valid, API_PORT: port })).toThrow(/API_PORT/);
  });

  it('rejects an unknown NODE_ENV', () => {
    expect(() => validateEnv({ ...valid, NODE_ENV: 'staging' })).toThrow(/NODE_ENV/);
  });
});
