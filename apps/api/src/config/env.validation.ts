import { plainToInstance } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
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

export enum LlmProvider {
  Anthropic = 'anthropic',
  Gemini = 'gemini',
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

  /** Which AI reads career pages. Claude is the target; Gemini's free tier is for trying it out. */
  @IsEnum(LlmProvider)
  LLM_PROVIDER: LlmProvider = LlmProvider.Anthropic;

  /** Claude API key for AI career-page extraction. Optional: without it AI sources fail. */
  @IsOptional()
  @IsString()
  ANTHROPIC_API_KEY?: string;

  @IsString()
  @MinLength(1)
  ANTHROPIC_MODEL: string = 'claude-opus-5-5';

  /** Google AI Studio key, used when `LLM_PROVIDER=gemini`. */
  @IsOptional()
  @IsString()
  GEMINI_API_KEY?: string;

  @IsString()
  @MinLength(1)
  GEMINI_MODEL: string = 'gemini-3.5-flash';

  /** Sent with every scraping request so site owners know who we are. */
  @IsString()
  @MinLength(5)
  SCRAPER_USER_AGENT: string = 'JobRadarBot/0.1 (+https://github.com/ShakedN/job_finder)';

  /** Minimum gap between two requests to the same host. */
  @IsInt()
  @Min(0)
  INGEST_REQUEST_DELAY_MS: number = 2000;

  /** Reduced pages above this size are rejected rather than truncated. */
  @IsInt()
  @Min(1000)
  AI_MAX_PAGE_CHARS: number = 1_000_000;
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
