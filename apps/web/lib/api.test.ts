import { describe, expect, it, vi } from 'vitest';
import {
  BffError,
  callEndpoint,
  fetchScreen,
  UpdateRequiredError,
  type BffClient,
} from './api';

const screen = {
  schemaVersion: 2,
  screenId: 'home',
  rev: '1',
  source: 'template',
  presentation: 'screen',
  maxAgeSec: 60,
  spec: { root: 'root', elements: {} },
};

function client(...responses: Response[]) {
  const fetcher = vi.fn<typeof fetch>(async () => responses.shift() ?? Response.json(screen));
  const bff: BffClient = { baseUrl: 'http://bff.test', capsHash: 'hash', token: () => 't', fetcher };
  return { bff, fetcher };
}

describe('fetchScreen', () => {
  it('sends the token, schema version and caps hash', async () => {
    const { bff, fetcher } = client();
    await fetchScreen(bff, 'offerDetail', { offerId: 'a b' });
    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(String(url)).toBe('http://bff.test/v1/screens/offerDetail?offerId=a+b');
    expect(init?.headers).toMatchObject({
      Authorization: 'Bearer t',
      'X-SDUI-Schema': '2',
      'X-SDUI-Caps': 'hash',
    });
  });

  it('rejects an error status and a body that is not a screen', async () => {
    await expect(fetchScreen(client(new Response(null, { status: 500 })).bff, 'home')).rejects
      .toBeInstanceOf(BffError);
    await expect(fetchScreen(client(Response.json({})).bff, 'home')).rejects.toThrow();
  });

  it('reports update_required as an error, never as a screen', async () => {
    const body = { schemaVersion: 2, status: 'update_required', screenId: 'home' };
    await expect(fetchScreen(client(Response.json(body)).bff, 'home')).rejects.toBeInstanceOf(
      UpdateRequiredError,
    );
  });

  it('renews the token once after a 401', async () => {
    const { bff, fetcher } = client(new Response(null, { status: 401 }));
    const renewToken = vi.fn(async () => {});
    await fetchScreen({ ...bff, renewToken }, 'home');
    expect(renewToken).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});

describe('callEndpoint', () => {
  it.each([
    [Response.json({ status: 'ok' }), { ok: true }],
    [
      Response.json({ fieldErrors: { name: 'Required' } }, { status: 422 }),
      { ok: false, fieldErrors: { name: 'Required' } },
    ],
    [Response.json({ nope: 1 }, { status: 422 }), { ok: false }],
    [new Response(null, { status: 502 }), { ok: false }],
  ])('maps a response to a result', async (response, result) => {
    expect(await callEndpoint(client(response).bff, 'profile.update', {})).toEqual(result);
  });
});
