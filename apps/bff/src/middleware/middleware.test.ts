import { sign } from 'hono/jwt';
import { describe, expect, it } from 'vitest';
import { createMemoryRateLimiter } from '../adapters/rate-limiter.js';
import { issueToken, verifyToken } from '../auth/jwt.js';
import { jwt, setup } from '../test-app.fixtures.js';

const bearer = (token: string) => ({ headers: { authorization: `Bearer ${token}` } });
const claims = {
  sub: 'user-1',
  iss: jwt.issuer,
  aud: jwt.audience,
  exp: Math.floor(Date.now() / 1000) + 60,
};

describe('auth', () => {
  it.each<[string, () => Promise<string> | string]>([
    ['no token', () => ''],
    ['garbage', () => 'abc'],
    ['another secret', () => issueToken({ ...jwt, secret: 'x'.repeat(40) }, 'user-1')],
    ['another issuer', () => issueToken({ ...jwt, issuer: 'other' }, 'user-1')],
    ['another audience', () => issueToken({ ...jwt, audience: 'other' }, 'user-1')],
    ['an expired token', () => issueToken(jwt, 'user-1', Date.now() - 2 * 3600 * 1000)],
    ['no expiry', () => sign({ ...claims, exp: undefined }, jwt.secret, 'HS256')],
    ['an unsafe subject', () => sign({ ...claims, sub: '../x' }, jwt.secret, 'HS256')],
  ])('answers 401 for %s', async (_name, token) => {
    const { app } = setup();
    expect((await app.request('/v1/screens/home', bearer(await token()))).status).toBe(401);
    const action = await app.request('/v1/actions/profile.update', {
      method: 'POST',
      ...bearer(await token()),
    });
    expect(action.status).toBe(401);
  });

  it('issues a working token from the dev issuer', async () => {
    const { app } = setup();
    const response = await app.request('/v1/dev/token', { method: 'POST' });
    const { token } = (await response.json()) as { token: string };
    expect((await app.request('/v1/screens/home', bearer(token))).status).toBe(200);
  });

  it('issues a token for any user only with the dev tools', async () => {
    const subject = async (devTools: boolean) => {
      const { app } = setup({ devTools });
      const response = await app.request('/v1/dev/token?user=user-9&segment=new', {
        method: 'POST',
      });
      const { token } = (await response.json()) as { token: string };
      return verifyToken(jwt, token);
    };
    expect(await subject(true)).toEqual({ userId: 'user-9', segment: 'new' });
    expect(await subject(false)).toEqual({ userId: 'user-1', segment: 'returning' });
  });

  it('has no issuer when it is disabled', async () => {
    const { app } = setup({ devToken: false });
    expect((await app.request('/v1/dev/token', { method: 'POST' })).status).toBe(404);
  });
});

describe('rate limit', () => {
  const limited = () =>
    setup({ rateLimiter: createMemoryRateLimiter({ max: 2, windowSec: 60 }) });

  it('answers 429 past the limit, before auth, with Retry-After', async () => {
    const { app } = limited();
    expect((await app.request('/v1/screens/home')).status).toBe(401);
    expect((await app.request('/v1/screens/home')).status).toBe(401);
    const response = await app.request('/v1/screens/home');
    expect(response.status).toBe(429);
    expect(response.headers.get('retry-after')).toBe('60');
  });

  it('counts each user separately', async () => {
    const { app } = limited();
    const one = await issueToken(jwt, 'user-1');
    for (let i = 0; i < 2; i += 1) await app.request('/v1/screens/home', bearer(one));
    expect((await app.request('/v1/screens/home', bearer(one))).status).toBe(429);
    const two = await issueToken(jwt, 'user-2');
    expect((await app.request('/v1/screens/home', bearer(two))).status).toBe(200);
  });

  it('does not give a made-up token its own bucket', async () => {
    const { app } = limited();
    for (let i = 0; i < 2; i += 1) await app.request('/v1/dev/token', { method: 'POST' });
    const invented = await app.request('/v1/dev/token', { method: 'POST', ...bearer('junk-1') });
    expect(invented.status).toBe(429);
  });

  it.each(['/healthz', '/readyz'])('never limits %s', async (path) => {
    const { app } = limited();
    for (let i = 0; i < 5; i += 1) expect((await app.request(path)).status).toBe(200);
  });

  it('starts a new window and bounds its keys', async () => {
    let time = 0;
    const limiter = createMemoryRateLimiter({ max: 1, windowSec: 1, maxKeys: 2, now: () => time });
    expect((await limiter.consume('a')).allowed).toBe(true);
    expect((await limiter.consume('a')).allowed).toBe(false);
    time = 1000;
    expect((await limiter.consume('a')).allowed).toBe(true);
    await limiter.consume('b');
    await limiter.consume('c'); // evicts "a"
    expect((await limiter.consume('a')).allowed).toBe(true);
  });
});

describe('headers', () => {
  it('allows the web origin to send the SDUI headers', async () => {
    const response = await setup().app.request('/v1/screens/home', {
      method: 'OPTIONS',
      headers: { origin: 'http://web.test', 'access-control-request-method': 'GET' },
    });
    expect(response.status).toBe(204);
    expect(response.headers.get('access-control-allow-origin')).toBe('http://web.test');
    expect(response.headers.get('access-control-allow-headers')).toContain('X-SDUI-Caps');
  });

  it('refuses another origin and sets secure headers', async () => {
    const response = await setup().app.request('/healthz', {
      headers: { origin: 'http://evil.test' },
    });
    expect(response.headers.get('access-control-allow-origin')).toBeNull();
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
  });
});
