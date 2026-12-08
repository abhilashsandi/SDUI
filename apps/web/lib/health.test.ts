import { describe, expect, it } from 'vitest';
import { getBffHealth } from './health';

const answering = (response: Response) => async () => response;

describe('getBffHealth', () => {
  it('reports a healthy BFF and asks /healthz', async () => {
    let url = '';
    const health = await getBffHealth('http://bff.test:4000', async (input) => {
      url = String(input);
      return Response.json({ status: 'ok' });
    });
    expect(health).toEqual({ up: true });
    expect(url).toBe('http://bff.test:4000/healthz');
  });

  it.each([
    ['an error status', answering(new Response(null, { status: 503 }))],
    ['a wrong body', answering(Response.json({ status: 'no' }))],
    ['a non-JSON body', answering(new Response('<html>'))],
    ['a network error', async () => Promise.reject(new Error('refused'))],
  ])('reports down on %s', async (_name, fetcher) => {
    expect((await getBffHealth(undefined, fetcher)).up).toBe(false);
  });

  it('reports a bad BFF_URL', async () => {
    const health = await getBffHealth('not a url');
    expect(health).toEqual({ up: false, reason: 'BFF_URL is not a valid http(s) URL' });
  });
});
