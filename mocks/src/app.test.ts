import { createOffersClient, createProfileClient } from '@sdui/java-clients';
import { describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { MAX_LATENCY_MS, parseLatency } from './chaos.js';

const app = createApp();
const options = {
  baseUrl: 'http://mocks.test',
  fetch: async (request: Request) => app.fetch(request),
};

describe('failure and latency injection', () => {
  it.each(['/offers', '/profiles/user-1'])('fails %s with a 5xx on ?fail=1', async (path) => {
    expect((await app.request(path)).status).toBe(200);
    expect((await app.request(`${path}?fail=1`)).status).toBe(503);
  });

  it('delays at least 200 ms on ?lat=200', async () => {
    const start = performance.now();
    const response = await app.request('/offers?lat=200');
    expect(response.status).toBe(200);
    expect(performance.now() - start).toBeGreaterThanOrEqual(200);
  });

  it('adds the configured latency to every call, unless ?lat= says otherwise', async () => {
    const slow = createApp({ latencyMs: 80 });
    let start = performance.now();
    await slow.request('/offers');
    expect(performance.now() - start).toBeGreaterThanOrEqual(80);
    start = performance.now();
    await slow.request('/offers?lat=200');
    expect(performance.now() - start).toBeGreaterThanOrEqual(200);
  });

  it('has a profile for every load-test user, and for nobody else unknown', async () => {
    expect((await app.request('/profiles/load-user-4999')).status).toBe(200);
    expect((await app.request('/profiles/nobody')).status).toBe(404);
  });

  it.each(['abc', '-1', '1.5', '', '1e3'])('returns 400 for lat="%s"', async (lat) => {
    expect((await app.request(`/offers?lat=${lat}`)).status).toBe(400);
  });

  it('caps the delay at 10 seconds', () => {
    expect(parseLatency('999999')).toBe(10_000);
    expect(MAX_LATENCY_MS).toBe(10_000);
  });

  it('keeps the health probe free of injection', async () => {
    expect((await app.request('/healthz?fail=1')).status).toBe(200);
  });
});

describe('services through the generated clients', () => {
  it('lists, reads and claims offers', async () => {
    const client = createOffersClient(options);
    const list = await client.GET('/offers');
    expect(list.data?.items).toHaveLength(2);

    const params = { path: { offerId: 'offer-coffee' } };
    const offer = await client.GET('/offers/{offerId}', { params });
    expect(offer.data?.id).toBe('offer-coffee');

    const claim = await client.POST('/offers/{offerId}/claim', {
      params,
      body: { userId: 'user-1' },
    });
    expect(claim.data?.status).toBe('claimed');
  });

  it('reads and updates a profile', async () => {
    const client = createProfileClient(options);
    const params = { path: { userId: 'user-1' } };
    const updated = await client.PATCH('/profiles/{userId}', {
      params,
      body: { displayName: 'Ravi' },
    });
    expect(updated.data?.displayName).toBe('Ravi');
    expect((await client.GET('/profiles/{userId}', { params })).data?.displayName).toBe('Ravi');
  });

  it('returns errors for unknown ids and bad bodies', async () => {
    expect((await app.request('/offers/nope')).status).toBe(404);
    expect((await app.request('/profiles/nope')).status).toBe(404);
    const bad = await app.request('/profiles/user-1', { method: 'PATCH', body: 'not json' });
    expect(bad.status).toBe(400);
  });
});
