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
  ])('names %s when it is "%s"', (name, value) => {
    expect(() => loadEnv({ [name]: value })).toThrow(name);
  });

  it.each<[string, string, Record<string, string | undefined>]>([
    ['PORT', 'a bad port', { PORT: 'not-a-port' }],
    ['JWT_SECRET', 'no NODE_ENV or secret', { NODE_ENV: undefined, JWT_SECRET: undefined }],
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
