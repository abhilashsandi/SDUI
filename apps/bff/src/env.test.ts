import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadEnv } from './env.js';

describe('environment (INV-14)', () => {
  it('has defaults for local development', () => {
    expect(loadEnv({ NODE_ENV: 'development' })).toMatchObject({
      NODE_ENV: 'development',
      HOST: '0.0.0.0',
      PORT: 4000,
      LOG_LEVEL: 'info',
      OFFERS_URL: 'http://localhost:4010',
      CORS_ORIGINS: ['http://localhost:3000'],
      ENABLE_DEV_TOKEN: true,
      DEV_TOOLS: true,
      SECTION_TIMEOUT_MS: 800,
    });
    expect(loadEnv({ NODE_ENV: 'test' }).DEV_TOOLS).toBe(true);
  });

  it('uses the mock model unless asked, and never needs a key', () => {
    expect(loadEnv({ NODE_ENV: 'test' })).toMatchObject({
      LLM_PROVIDER: 'mock',
      LLM_TIMEOUT_MS: 2500,
      LLM_MODEL: 'gemini-3.5-flash-lite',
      METRICS_PORT: 9464,
    });
    const gemini = loadEnv({
      NODE_ENV: 'test',
      LLM_PROVIDER: 'gemini',
      GOOGLE_GENERATIVE_AI_API_KEY: '',
      OTEL_EXPORTER_OTLP_ENDPOINT: '',
    });
    expect(gemini.GOOGLE_GENERATIVE_AI_API_KEY).toBeUndefined();
    expect(gemini.OTEL_EXPORTER_OTLP_ENDPOINT).toBeUndefined();
  });

  it('keeps background cache fill off unless asked (ADR 021)', () => {
    expect(loadEnv({ NODE_ENV: 'test' })).toMatchObject({
      LLM_BACKGROUND_FILL: false,
      LLM_BACKGROUND_TIMEOUT_MS: 15_000,
    });
    expect(loadEnv({ NODE_ENV: 'test', LLM_BACKGROUND_FILL: 'true' }).LLM_BACKGROUND_FILL).toBe(
      true,
    );
  });

  it('refuses section timeouts that would let data loading outlast the deadline (OKR-2)', () => {
    const base = { NODE_ENV: 'test', LLM_TIMEOUT_MS: '2000' };
    expect(() => loadEnv({ ...base, SECTION_TIMEOUT_MS: '2000' })).toThrow('SECTION_TIMEOUT_MS');
    expect(loadEnv({ ...base, SECTION_TIMEOUT_MS: '1999' }).SECTION_TIMEOUT_MS).toBe(1999);
  });

  it('needs a Redis URL only when Redis holds the state', () => {
    expect(loadEnv({ NODE_ENV: 'test' }).STATE_STORE).toBe('memory');
    expect(() => loadEnv({ NODE_ENV: 'test', STATE_STORE: 'redis' })).toThrow('REDIS_URL');
    const env = loadEnv({ NODE_ENV: 'test', STATE_STORE: 'redis', REDIS_URL: 'redis://r:6379' });
    expect(env.REDIS_URL).toBe('redis://r:6379');
  });

  it('drains before closing in production, within the shutdown deadline', () => {
    const secret = 'a-production-secret-of-32-characters';
    expect(loadEnv({ JWT_SECRET: secret }).SHUTDOWN_DRAIN_MS).toBe(3000);
    expect(loadEnv({ NODE_ENV: 'development' }).SHUTDOWN_DRAIN_MS).toBe(0);
    const late = { NODE_ENV: 'test', SHUTDOWN_DRAIN_MS: '500', SHUTDOWN_TIMEOUT_MS: '500' };
    expect(() => loadEnv(late)).toThrow('SHUTDOWN_DRAIN_MS');
  });

  const secret = 'a-production-secret-of-32-characters';

  it('requires a JWT secret and turns the dev issuer off in production', () => {
    expect(() => loadEnv({ NODE_ENV: 'production' })).toThrow('JWT_SECRET');
    const env = loadEnv({ NODE_ENV: 'production', JWT_SECRET: secret });
    expect(env.ENABLE_DEV_TOKEN).toBe(false);
    const enabled = { NODE_ENV: 'production', JWT_SECRET: secret, ENABLE_DEV_TOKEN: 'true' };
    expect(loadEnv(enabled).ENABLE_DEV_TOKEN).toBe(true);
  });

  it('treats an unset NODE_ENV as production', () => {
    expect(() => loadEnv({})).toThrow('JWT_SECRET');
    expect(loadEnv({ JWT_SECRET: secret })).toMatchObject({
      NODE_ENV: 'production',
      ENABLE_DEV_TOKEN: false,
      DEV_TOOLS: false,
    });
    const enabled = loadEnv({ JWT_SECRET: secret, ENABLE_DEV_TOKEN: 'true' });
    expect(enabled).toMatchObject({ ENABLE_DEV_TOKEN: true, DEV_TOOLS: false });
  });

  it('never prints a rejected value', () => {
    expect(() => loadEnv({ JWT_SECRET: 'short-secret' })).not.toThrow(/short-secret/);
    expect(() => loadEnv({ JWT_SECRET: 'short-secret' })).toThrow('JWT_SECRET');
  });

  it.each([
    ['PORT', 'abc'],
    ['PORT', '70000'],
    ['PORT', ''],
    ['LOG_LEVEL', 'loud'],
    ['NODE_ENV', 'staging'],
    ['HOST', ''],
    ['OFFERS_URL', 'ftp://x'],
    ['CORS_ORIGINS', '*'],
    ['ENABLE_DEV_TOKEN', 'yes'],
    ['RATE_LIMIT_MAX', '0'],
    ['LLM_PROVIDER', 'openai'],
    ['LLM_TIMEOUT_MS', '3000'],
    ['LLM_BACKGROUND_FILL', 'yes'],
    ['LLM_BACKGROUND_TIMEOUT_MS', '0'],
    ['METRICS_PORT', '-1'],
    ['OTEL_EXPORTER_OTLP_ENDPOINT', 'collector'],
    ['STATE_STORE', 'disk'],
    ['REDIS_URL', 'http://localhost:6379'],
    ['REDIS_URL', 'not a url'],
    ['SHUTDOWN_DRAIN_MS', '-1'],
    ['UPSTREAM_CONNECTIONS', '0'],
  ])('names %s when it is "%s"', (name, value) => {
    expect(() => loadEnv({ [name]: value })).toThrow(name);
  });

  it.each<[string, string, Record<string, string | undefined>]>([
    ['PORT', 'a bad port', { PORT: 'not-a-port' }],
    ['JWT_SECRET', 'no NODE_ENV or secret', { NODE_ENV: undefined, JWT_SECRET: undefined }],
    ['REDIS_URL', 'a bad Redis URL', { STATE_STORE: 'redis', REDIS_URL: 'localhost:6379' }],
  ])(
    'stops the process at startup naming %s, given %s',
    (name, _case, overrides) => {
      const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/server.ts'], {
        cwd: fileURLToPath(new URL('..', import.meta.url)),
        env: { ...process.env, ...overrides },
        encoding: 'utf8',
        timeout: 20_000,
      });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain(name);
    },
    30_000,
  );
});
