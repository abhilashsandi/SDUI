import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadEnv } from './env.js';

describe('environment (INV-14)', () => {
  it('has defaults for local development', () => {
    expect(loadEnv({})).toMatchObject({
      NODE_ENV: 'development',
      HOST: '0.0.0.0',
      PORT: 4000,
      LOG_LEVEL: 'info',
      OFFERS_URL: 'http://localhost:4010',
      CORS_ORIGINS: ['http://localhost:3000'],
      ENABLE_DEV_TOKEN: true,
    });
  });

  const secret = 'a-production-secret-of-32-characters';

  it('requires a JWT secret and turns the dev issuer off in production', () => {
    expect(() => loadEnv({ NODE_ENV: 'production' })).toThrow('JWT_SECRET');
    const env = loadEnv({ NODE_ENV: 'production', JWT_SECRET: secret });
    expect(env.ENABLE_DEV_TOKEN).toBe(false);
    const enabled = { NODE_ENV: 'production', JWT_SECRET: secret, ENABLE_DEV_TOKEN: 'true' };
    expect(loadEnv(enabled).ENABLE_DEV_TOKEN).toBe(true);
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

  it('stops the process at startup with a non-zero exit', () => {
    const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/server.ts'], {
      cwd: fileURLToPath(new URL('..', import.meta.url)),
      env: { ...process.env, PORT: 'not-a-port' },
      encoding: 'utf8',
      timeout: 20_000,
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('PORT');
  }, 30_000);
});
