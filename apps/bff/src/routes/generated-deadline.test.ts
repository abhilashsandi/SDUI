import { Screen } from '@sdui/schema';
import { describe, expect, it } from 'vitest';
import { createMemoryCacheStore } from '../adapters/cache-store.js';
import { recording } from '../llm/llm.fixtures.js';
import { createMockProvider } from '../llm/mock-provider.js';
import type { SectionSourceOptions } from '../llm/section-source.js';
import { issueToken } from '../auth/jwt.js';
import { FULL_CAPS, jwt, setup } from '../test-app.fixtures.js';

const PATH = '/v1/screens/home/generated';
const read = async (response: Response) => Screen.parse(await response.json());
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A model that answers after `ms`, unless its signal aborts first. */
function slowModel(ms: number) {
  return recording(async (input, signal) => {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(resolve, ms);
      signal.addEventListener('abort', () => {
        clearTimeout(timer);
        reject(new Error('aborted'));
      });
    });
    return createMockProvider().generate(input, signal);
  });
}

const options = (
  provider: SectionSourceOptions['provider'],
  extra: Partial<SectionSourceOptions & { timeoutMs: number }> = {},
) => ({
  llm: {
    provider,
    cache: createMemoryCacheStore(),
    cacheTtlSec: 60,
    // Room for a busy test run to load the data before the deadline.
    timeoutMs: 400,
    ...extra,
  },
});

describe('generated screen deadline (OKR-2)', () => {
  it('serves the template within 2.6 s when backends and the model are both slow', async () => {
    const model = recording((input, signal) =>
      createMockProvider('timeout').generate(input, signal),
    );
    const { app, java } = setup(options(model.provider, { timeoutMs: 2500 }));
    const token = await issueToken(jwt, 'user-1');
    const headers = {
      authorization: `Bearer ${token}`,
      'x-sdui-caps': FULL_CAPS,
    };
    // Warm: a cold first request also pays for loading code, which a busy test run stretches.
    await app.request('/v1/screens/home', { headers });
    // Just inside the 500 ms section timeout, so the data loads and the model is asked.
    java.delayMs = { offers: 450, profile: 450 };
    // Times the BFF alone: the token and the parse of the answer are the client's work.
    const started = performance.now();
    const response = await app.request(PATH, { headers });
    expect(performance.now() - started).toBeLessThanOrEqual(2600);
    expect((await read(response)).source).toBe('fallback');
    expect(model.calls).toHaveLength(1);
    expect(model.calls[0]?.signal.aborted).toBe(true);
  }, 10_000);

  it('by default stops a late call, so the next request asks again', async () => {
    const model = slowModel(800);
    const { authorized } = setup(options(model.provider));
    expect((await read(await authorized(PATH))).source).toBe('fallback');
    await wait(900);
    expect((await read(await authorized(PATH))).source).toBe('fallback');
    expect(model.calls).toHaveLength(2);
    expect(model.calls[0]?.signal.aborted).toBe(true);
  });

  it('with background fill, answers on time and lets a late call fill the cache (ADR 021)', async () => {
    const model = slowModel(800);
    const { authorized, lines } = setup(options(model.provider, { backgroundTimeoutMs: 5000 }));
    const started = performance.now();
    expect((await read(await authorized(PATH))).source).toBe('fallback');
    expect(performance.now() - started).toBeLessThan(800);
    expect(lines.some((line) => line.reason === 'timeout')).toBe(true);
    await wait(900);
    expect((await read(await authorized(PATH))).source).toBe('llm');
    expect(model.calls).toHaveLength(1);
  });

  it('with background fill, still ends a call at its own hard limit', async () => {
    const model = recording((input, signal) =>
      createMockProvider('timeout').generate(input, signal),
    );
    const { authorized } = setup(options(model.provider, { backgroundTimeoutMs: 1000 }));
    expect((await read(await authorized(PATH))).source).toBe('fallback');
    expect(model.calls[0]?.signal.aborted).toBe(false);
    await wait(900);
    expect(model.calls[0]?.signal.aborted).toBe(true);
    // The failed call cached nothing, so the next request asks again.
    await authorized(PATH);
    expect(model.calls).toHaveLength(2);
  });
});
