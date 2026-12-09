import { describe, expect, it } from 'vitest';
import { issueToken } from '../auth/jwt.js';
import { COMPONENT_TYPES } from '@sdui/schema';
import { createCapsManifest } from '@sdui/schema/caps';
import { jwt, setup } from '../test-app.fixtures.js';

/** A client without offer cards, and the current one. */
const noCards = createCapsManifest(COMPONENT_TYPES.filter((type) => type !== 'OfferCardV2'));
const full = createCapsManifest(COMPONENT_TYPES);
const caps = { find: async (hash: string) => [noCards, full].find((item) => item.hash === hash) };

describe('ETag (CAP-7)', () => {
  const get = (context: ReturnType<typeof setup>, headers: Record<string, string> = {}) =>
    context.authorized('/v1/screens/home', { headers });
  const etag = async (response: Promise<Response>) => (await response).headers.get('etag') ?? '';

  it('answers 304 with no body to a matching If-None-Match', async () => {
    const context = setup();
    const first = await etag(get(context));
    expect(first).toMatch(/^"[A-Za-z0-9_-]{43}"$/);
    for (const value of [first, `W/${first}`, `"other", ${first}`]) {
      const response = await get(context, { 'if-none-match': value });
      expect(response.status).toBe(304);
      expect(await response.text()).toBe('');
      expect(response.headers.get('etag')).toBe(first);
      expect(response.headers.get('cache-control')).toBe('private, no-cache');
      expect(response.headers.get('vary')).toContain('Authorization, X-SDUI-Caps, X-SDUI-Schema');
    }
    expect((await get(context, { 'if-none-match': '"other"' })).status).toBe(200);
  });

  it('changes with the content, caps, user and variant', async () => {
    const context = setup({ caps });
    const tags = [await etag(get(context))];
    tags.push(await etag(get(context, { 'x-sdui-caps': noCards.hash })));
    // user-2 has no profile, and the offers screen is identical for everyone.
    const other = { authorization: `Bearer ${await issueToken(jwt, 'user-2')}` };
    tags.push(await etag(get(context, other)));
    context.writeFlags({ 'home.variant': { default: 'b' } });
    tags.push(await etag(get(context)));
    context.writeKv({ home: { copy: { greeting: 'Hi {name}' } } });
    tags.push(await etag(get(context)));
    expect(new Set(tags).size).toBe(tags.length);

    const offers = (headers: Record<string, string> = {}) =>
      etag(context.authorized('/v1/screens/offers', { headers }));
    expect(await offers(other)).not.toBe(await offers());
  });
});
