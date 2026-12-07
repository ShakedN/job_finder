/**
 * Runs in every e2e test file before any import of AppModule (ConfigModule validates env at load).
 * Each Jest worker gets its own database so test files running in parallel never collide.
 */
const base = process.env.MONGO_BASE_URI;
if (!base) throw new Error('MONGO_BASE_URI is not set; is globalSetup configured?');

const url = new URL(base);
url.pathname = `/jobradar-e2e-${process.env.JEST_WORKER_ID ?? '1'}`;

Object.assign(process.env, {
  MONGO_URI: url.toString(),
  JWT_SECRET: 'e2e-test-secret-that-is-at-least-32-characters',
  JWT_EXPIRES_IN: '15m',
  // High defaults so ordinary suites never hit rate limits; throttling.e2e-spec overrides them.
  THROTTLE_LOGIN_LIMIT: '1000',
  THROTTLE_REGISTER_LIMIT: '1000',
});
