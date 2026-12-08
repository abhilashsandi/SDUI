import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { MOCK_MODES } from './llm/mock-provider.js';

/** Only for local development and tests; anything else must set JWT_SECRET. */
export const DEV_JWT_SECRET = 'local-development-only-secret-0000';

const HttpUrl = z.url({ protocol: /^https?$/ });

/** Compose passes unset variables through as empty strings. */
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === '' ? undefined : value), schema.optional());

const Env = z
  .object({
    // Unset means production: development defaults must be asked for (INV-14).
    NODE_ENV: z.enum(['development', 'test', 'production']).default('production'),
    HOST: z.string().min(1).default('0.0.0.0'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    KV_FILE: z
      .string()
      .min(1)
      .default(() => fileURLToPath(new URL('../content/screens.json', import.meta.url))),
    FLAGS_FILE: z
      .string()
      .min(1)
      .default(() => fileURLToPath(new URL('../content/flags.json', import.meta.url))),
    CAPS_DIR: z
      .string()
      .min(1)
      .default(() => fileURLToPath(new URL('../caps', import.meta.url))),
    // Shared state (ADR 022): memory is per process, redis makes replicas agree.
    STATE_STORE: z.enum(['memory', 'redis']).default('memory'),
    REDIS_URL: optional(z.url({ protocol: /^rediss?$/, error: 'must be a redis:// URL' })),
    REDIS_PREFIX: z.string().min(1).default('sdui:'),
    REDIS_TIMEOUT_MS: z.coerce.number().int().min(1).max(5000).default(250),
    FLAGS_CACHE_TTL_MS: z.coerce.number().int().min(0).max(60_000).default(1000),
    // Longer than the load balancer keeps an idle connection, so this side never closes first.
    KEEP_ALIVE_TIMEOUT_MS: z.coerce.number().int().min(1000).max(300_000).default(65_000),
    SHUTDOWN_DRAIN_MS: z.coerce.number().int().min(0).max(60_000).optional(),
    SHUTDOWN_TIMEOUT_MS: z.coerce.number().int().min(1).max(120_000).default(15_000),
    // Per upstream origin.
    UPSTREAM_CONNECTIONS: z.coerce.number().int().min(1).max(10_000).default(256),
    OFFERS_URL: HttpUrl.default('http://localhost:4010'),
    PROFILE_URL: HttpUrl.default('http://localhost:4010'),
    UPSTREAM_TIMEOUT_MS: z.coerce.number().int().min(1).max(30_000).default(1000),
    SECTION_TIMEOUT_MS: z.coerce.number().int().min(1).max(30_000).default(800),
    BREAKER_FAILURES: z.coerce.number().int().min(1).default(5),
    BREAKER_RESET_MS: z.coerce.number().int().min(1).default(10_000),
    CORS_ORIGINS: z
      .string()
      .default('http://localhost:3000')
      .transform((value) => value.split(',').map((origin) => origin.trim()))
      .pipe(z.array(HttpUrl)),
    RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(300),
    RATE_LIMIT_WINDOW_SEC: z.coerce.number().int().min(1).default(60),
    JWT_SECRET: z.string().min(32).optional(),
    JWT_ISSUER: z.string().min(1).default('sdui-mock-issuer'),
    JWT_AUDIENCE: z.string().min(1).default('sdui-bff'),
    ENABLE_DEV_TOKEN: z.enum(['true', 'false']).optional(),
    LLM_PROVIDER: z.enum(['mock', 'gemini']).default('mock'),
    LLM_MOCK_MODE: z.enum(MOCK_MODES).default('success'),
    LLM_MODEL: z
      .string()
      .regex(/^[a-z0-9.-]+$/)
      .default('gemini-3.5-flash-lite'),
    // Never required: without it the Gemini provider falls back to templates.
    GOOGLE_GENERATIVE_AI_API_KEY: optional(z.string().trim().min(1)),
    // Capped so that a timed-out request still answers within 2.6 s (OKR-2).
    LLM_TIMEOUT_MS: z.coerce.number().int().min(1).max(2500).default(2500),
    // Opt-in (ADR 021): a call may outlive its request, up to its own limit, only to fill the cache.
    LLM_BACKGROUND_FILL: z.enum(['true', 'false']).default('false'),
    LLM_BACKGROUND_TIMEOUT_MS: z.coerce.number().int().min(1).max(60_000).default(15_000),
    LLM_CACHE_TTL_SEC: z.coerce.number().int().min(1).max(86_400).default(300),
    METRICS_PORT: z.coerce.number().int().min(0).max(65535).default(9464),
    OTEL_EXPORTER_OTLP_ENDPOINT: optional(HttpUrl),
  })
  .transform((env, ctx) => {
    const development = env.NODE_ENV !== 'production';
    const secret = env.JWT_SECRET ?? (development ? DEV_JWT_SECRET : undefined);
    if (secret === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['JWT_SECRET'],
        message: 'required unless NODE_ENV is development or test',
      });
      return z.NEVER;
    }
    // The template needs the data, so data that loads past the deadline would break OKR-2.
    if (env.SECTION_TIMEOUT_MS >= env.LLM_TIMEOUT_MS) {
      ctx.addIssue({
        code: 'custom',
        path: ['SECTION_TIMEOUT_MS'],
        message: 'must be less than LLM_TIMEOUT_MS',
      });
      return z.NEVER;
    }
    if (env.STATE_STORE === 'redis' && env.REDIS_URL === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['REDIS_URL'],
        message: 'required when STATE_STORE is redis',
      });
      return z.NEVER;
    }
    // No load balancer to wait for in development, so restarts stay quick.
    const drainMs = env.SHUTDOWN_DRAIN_MS ?? (development ? 0 : 3000);
    if (drainMs >= env.SHUTDOWN_TIMEOUT_MS) {
      ctx.addIssue({
        code: 'custom',
        path: ['SHUTDOWN_DRAIN_MS'],
        message: 'must be less than SHUTDOWN_TIMEOUT_MS',
      });
      return z.NEVER;
    }
    return {
      ...env,
      // Only read with STATE_STORE=redis, which requires it.
      REDIS_URL: env.REDIS_URL ?? '',
      SHUTDOWN_DRAIN_MS: drainMs,
      JWT_SECRET: secret,
      // Off outside development unless asked for.
      ENABLE_DEV_TOKEN: env.ENABLE_DEV_TOKEN ? env.ENABLE_DEV_TOKEN === 'true' : development,
      /** Admin preview, fault injection and tokens for any user. Never on in production. */
      DEV_TOOLS: development,
      LLM_BACKGROUND_FILL: env.LLM_BACKGROUND_FILL === 'true',
    };
  });

export type Env = z.infer<typeof Env>;

/** Throws an error that names each bad variable but never prints its value. */
export function loadEnv(source: Record<string, string | undefined>): Env {
  const result = Env.safeParse(source);
  if (result.success) return result.data;
  const problems = result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
  throw new Error(`Invalid environment variables: ${problems.join('; ')}`);
}
