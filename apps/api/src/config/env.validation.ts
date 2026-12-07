import { plainToInstance } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsString,
  Matches,
  Max,
  Min,
  MinLength,
  validateSync,
} from 'class-validator';
import { DURATION_PATTERN } from './duration';

export enum NodeEnv {
  Development = 'development',
  Production = 'production',
  Test = 'test',
}

export class EnvironmentVariables {
  @IsEnum(NodeEnv)
  NODE_ENV: NodeEnv = NodeEnv.Development;

  @IsInt()
  @Min(1)
  @Max(65535)
  API_PORT: number = 3000;

  @IsString()
  @Matches(/^mongodb(\+srv)?:\/\/.+/, {
    message: 'MONGO_URI must be a mongodb:// or mongodb+srv:// URI',
  })
  MONGO_URI: string;

  /** Comma-separated list of allowed browser origins. */
  @IsString()
  CORS_ORIGIN: string = 'http://localhost:5173';

  /** HMAC secret for signing access tokens. Generate with `openssl rand -base64 48`. */
  @IsString()
  @MinLength(32, { message: 'JWT_SECRET must be at least 32 characters' })
  JWT_SECRET: string;

  /** Access token lifetime, e.g. `15m`, `1h`, `7d`. */
  @Matches(DURATION_PATTERN, {
    message: 'JWT_EXPIRES_IN must be a duration like 30s, 15m, 1h or 7d',
  })
  JWT_EXPIRES_IN: string = '1h';

  /** Rate-limit window for the auth endpoints. */
  @IsInt()
  @Min(1)
  THROTTLE_TTL_SECONDS: number = 60;

  /** Max login attempts per IP per window. */
  @IsInt()
  @Min(1)
  THROTTLE_LOGIN_LIMIT: number = 5;

  /** Max registrations per IP per window. */
  @IsInt()
  @Min(1)
  THROTTLE_REGISTER_LIMIT: number = 3;
}

/**
 * Validates `process.env` at boot (used by ConfigModule). Throws with every problem listed,
 * so a misconfigured deployment fails fast instead of at first use.
 */
export function validateEnv(config: Record<string, unknown>): EnvironmentVariables {
  const env = plainToInstance(EnvironmentVariables, config, { enableImplicitConversion: true });
  const errors = validateSync(env, { skipMissingProperties: false });
  if (errors.length > 0) {
    const details = errors.flatMap((e) => Object.values(e.constraints ?? {})).join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  return env;
}
