import { fileURLToPath } from 'node:url';
import { z } from 'zod';

/** Only for local development and tests; production must set JWT_SECRET. */
export const DEV_JWT_SECRET = 'local-development-only-secret-0000';

const HttpUrl = z.url({ protocol: /^https?$/ });

const Env = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    HOST: z.string().min(1).default('0.0.0.0'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    KV_FILE: z
      .string()
      .min(1)
      .default(() => fileURLToPath(new URL('../content/screens.json', import.meta.url))),
    OFFERS_URL: HttpUrl.default('http://localhost:4010'),
    PROFILE_URL: HttpUrl.default('http://localhost:4010'),
    UPSTREAM_TIMEOUT_MS: z.coerce.number().int().min(1).max(30_000).default(1000),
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
  })
  .transform((env, ctx) => {
    const production = env.NODE_ENV === 'production';
    if (production && env.JWT_SECRET === undefined) {
      ctx.addIssue({ code: 'custom', path: ['JWT_SECRET'], message: 'required in production' });
      return z.NEVER;
    }
    return {
      ...env,
      JWT_SECRET: env.JWT_SECRET ?? DEV_JWT_SECRET,
      // Off in production unless asked for, as local Compose does.
      ENABLE_DEV_TOKEN: env.ENABLE_DEV_TOKEN ? env.ENABLE_DEV_TOKEN === 'true' : !production,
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
