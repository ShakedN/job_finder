import type { ConfigService } from '@nestjs/config';
import type { ThrottlerModuleOptions } from '@nestjs/throttler';
import type { EnvironmentVariables } from '../config/env.validation';

/**
 * Named throttlers. ThrottlerGuard is applied only to AuthController, and each route skips the
 * other route's throttler, so login and register are counted separately.
 */
export const LOGIN_THROTTLER = 'login';
export const REGISTER_THROTTLER = 'register';

export function throttlerOptions(
  config: ConfigService<EnvironmentVariables, true>,
): ThrottlerModuleOptions {
  const ttl = config.get('THROTTLE_TTL_SECONDS', { infer: true }) * 1000;
  return {
    errorMessage: 'Too many attempts, please try again later',
    throttlers: [
      { name: LOGIN_THROTTLER, ttl, limit: config.get('THROTTLE_LOGIN_LIMIT', { infer: true }) },
      {
        name: REGISTER_THROTTLER,
        ttl,
        limit: config.get('THROTTLE_REGISTER_LIMIT', { infer: true }),
      },
    ],
  };
}
