import { describe, expect, it } from 'vitest';
import { createOffersClient, createProfileClient } from './index.js';

function recorder() {
  const urls: string[] = [];
  const fetch = async (request: Request) => {
    urls.push(request.url);
    return Response.json({});
  };
  return { urls, fetch };
}

describe('client factories', () => {
  it('calls the offers service at the given base URL', async () => {
    const { urls, fetch } = recorder();
    const client = createOffersClient({ baseUrl: 'http://offers.test', fetch });
    await client.GET('/offers/{offerId}', { params: { path: { offerId: 'a b' } } });
    expect(urls).toEqual(['http://offers.test/offers/a%20b']);
  });

  it('calls the profile service at the given base URL', async () => {
    const { urls, fetch } = recorder();
    const client = createProfileClient({ baseUrl: 'http://profile.test', fetch });
    await client.GET('/profiles/{userId}', { params: { path: { userId: 'user-1' } } });
    expect(urls).toEqual(['http://profile.test/profiles/user-1']);
  });
});
