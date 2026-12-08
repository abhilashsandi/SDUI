import { describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { createLogger } from './logger.js';

function setup() {
  const lines: Record<string, unknown>[] = [];
  const logger = createLogger('info', { write: (line) => lines.push(JSON.parse(line)) });
  return { app: createApp({ logger }), lines };
}

describe('probes', () => {
  it.each([
    ['/healthz', { status: 'ok' }],
    ['/readyz', { status: 'ready' }],
  ])('answers %s with 200 JSON', async (path, body) => {
    const response = await setup().app.request(path);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/json');
    expect(await response.json()).toEqual(body);
  });
});

describe('request ID', () => {
  it('is generated, returned and logged', async () => {
    const { app, lines } = setup();
    const response = await app.request('/healthz');
    const id = response.headers.get('x-request-id');
    expect(id).toBeTruthy();
    expect(lines).toContainEqual(
      expect.objectContaining({ requestId: id, path: '/healthz', status: 200 }),
    );
  });

  it('keeps the caller’s ID', async () => {
    const response = await setup().app.request('/healthz', {
      headers: { 'x-request-id': 'abc-123' },
    });
    expect(response.headers.get('x-request-id')).toBe('abc-123');
  });
});
