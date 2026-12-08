import { Screen } from '@sdui/schema';
import { describe, expect, it } from 'vitest';
import { issueToken } from '../auth/jwt.js';
import { createGeminiProvider } from '../llm/gemini-provider.js';
import { FAKE_KEY, geminiError, geminiReply, llm, recording } from '../llm/llm.fixtures.js';
import { createMockProvider } from '../llm/mock-provider.js';
import { jwt, setup } from '../test-app.fixtures.js';

const PATH = '/v1/screens/home/generated';
const read = async (response: Response) => Screen.parse(await response.json());
const texts = (screen: Screen) =>
  Object.values(screen.elements).map((node) => node.props.title ?? node.props.text);
const reasons = (lines: Record<string, unknown>[]) =>
  lines.filter((line) => line.msg === 'served the template').map((line) => line.reason);
const greeting = { type: 'greeting', salutation: 'Hello' };
const answering = (value: unknown) => recording(() => value);

describe('GET /v1/screens/:id/generated', () => {
  it('serves a model-arranged screen, private and with an ETag (CAP-8)', async () => {
    const { authorized } = setup();
    const response = await authorized(PATH);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-cache');
    const etag = response.headers.get('etag') ?? '';
    const screen = await read(response);
    expect(screen.source).toBe('llm');
    expect(texts(screen)).toContain('Good to see you again, Asha');
    expect(screen.elements['card:offer-coffee']?.type).toBe('OfferCardV2');

    const again = await authorized(PATH, { headers: { 'if-none-match': etag } });
    expect(again.status).toBe(304);
  });

  it('downgrades for a client without caps', async () => {
    const { authorized } = setup();
    const screen = await read(await authorized(PATH, { headers: { 'x-sdui-caps': '' } }));
    const types = Object.values(screen.elements).map((node) => node.type);
    expect(types).toContain('OfferCard');
    expect(types).not.toContain('OfferCardV2');
  });

  it('arranges the offers screen, and has no generated form of the others', async () => {
    const { authorized } = setup();
    expect((await read(await authorized('/v1/screens/offers/generated'))).source).toBe('llm');
    for (const id of ['profile', 'offerDetail', 'nope']) {
      expect((await authorized(`/v1/screens/${id}/generated`)).status).toBe(404);
    }
  });

  it('does not call the model again, but composes user data afresh', async () => {
    const model = recording((input, signal) => createMockProvider().generate(input, signal));
    const { authorized, java } = setup(llm(model.provider));
    await authorized(PATH);
    java.profile = { ...java.profile, displayName: 'Noor' };
    const screen = await read(await authorized(PATH));
    expect(model.calls).toHaveLength(1);
    expect(screen.source).toBe('llm');
    expect(texts(screen)).toContain('Good to see you again, Noor');
  });

  it('asks again when the offer catalog or the segment changes', async () => {
    const model = recording((input, signal) => createMockProvider().generate(input, signal));
    const { authorized, java } = setup(llm(model.provider));
    await authorized(PATH);
    java.offers = [{ id: 'offer-tea', title: 'Tea' }];
    await authorized(PATH);
    const token = await issueToken(jwt, 'user-1', Date.now(), 'new');
    await authorized(PATH, { headers: { authorization: `Bearer ${token}` } });
    expect(model.calls.map((call) => call.input.segment)).toEqual([
      'returning',
      'returning',
      'new',
    ]);
  });

  it('shares sections between users of a segment, and nothing else (INV-12)', async () => {
    const model = recording((input, signal) => createMockProvider().generate(input, signal));
    const { authorized, java } = setup(llm(model.provider));
    const first = await authorized(PATH);
    java.profile = { userId: 'user-2', displayName: 'Bruno', tier: 'standard' };
    const token = await issueToken(jwt, 'user-2');
    const second = await authorized(PATH, { headers: { authorization: `Bearer ${token}` } });

    expect(model.calls).toHaveLength(1);
    expect(second.headers.get('etag')).not.toBe(first.headers.get('etag'));
    const other = JSON.stringify(await read(second));
    expect(other).toContain('Bruno');
    expect(other).not.toContain('Asha');
    expect(JSON.stringify(model.calls[0]?.input)).not.toMatch(/Asha|user-1|premium/);
  });

  it('makes one call for requests that arrive together', async () => {
    const model = recording(async (input, signal) => {
      await new Promise((resolve) => setTimeout(resolve, 100));
      return createMockProvider().generate(input, signal);
    });
    const { authorized } = setup(llm(model.provider));
    const screens = await Promise.all(
      [1, 2, 3].map(async () => read(await authorized(PATH))),
    );
    expect(model.calls).toHaveLength(1);
    expect(screens.map((screen) => screen.source)).toEqual(['llm', 'llm', 'llm']);
  });

  it.each([
    ['a provider that stops when asked', createMockProvider('timeout')],
    ['a provider that ignores the signal', answering(new Promise(() => {})).provider],
  ])(
    'serves the template within 2.6 s with %s (OKR-2)',
    async (_name, provider) => {
      let signal: AbortSignal | undefined;
      const spy = recording((input, abort) => {
        signal = abort;
        return provider.generate(input, abort);
      });
      const { authorized, lines } = setup(llm(spy.provider));
      const started = performance.now();
      const screen = await read(await authorized(PATH));
      expect(performance.now() - started).toBeLessThanOrEqual(2600);
      expect(screen.source).toBe('fallback');
      expect(texts(screen)).toContain('Welcome back, Asha');
      expect(signal?.aborted).toBe(true);
      expect(reasons(lines)).toEqual(['timeout']);
    },
    10_000,
  );

  it.each<[string, unknown]>([
    ['an unknown section type', { sections: [greeting, { type: 'html', markup: 'x' }] }],
    ['an extra URL field', { sections: [{ ...greeting, imageUrl: 'https://evil.test/a' }] }],
    ['an action', { sections: [{ ...greeting, on: { press: { type: 'reload' } } }] }],
    ['an extra top-level field', { sections: [greeting], root: 'x' }],
    ['oversized text', { sections: [{ ...greeting, salutation: 'x'.repeat(41) }] }],
    ['a link in text', { sections: [{ ...greeting, salutation: 'see https://evil.test' }] }],
    ['a bare domain', { sections: [{ ...greeting, salutation: 'Claim at evil.test now' }] }],
    ['an e-mail address', { sections: [{ ...greeting, salutation: 'Write to a@evil.test' }] }],
    ['a bidi override', { sections: [{ ...greeting, salutation: 'Hi \u202Emarkup' }] }],
    [
      'a route outside the list',
      { sections: [{ type: 'ctaRow', buttons: [{ label: 'Go', route: 'admin' }] }] },
    ],
    ['too many sections', { sections: Array.from({ length: 9 }, () => greeting) }],
    ['zero sections', { sections: [] }],
    ['a string', 'Here is your screen!'],
    ['nothing', null],
  ])('serves the template for %s (INV-15)', async (_name, output) => {
    const model = answering(output);
    const { authorized, lines } = setup(llm(model.provider));
    const screen = await read(await authorized(PATH));
    expect(screen.source).toBe('fallback');
    expect(JSON.stringify(screen)).not.toMatch(/evil\.test|markup/);
    expect(reasons(lines)).toEqual(['invalid_output']);
    // Nothing bad is cached: the next request asks again.
    await authorized(PATH);
    expect(model.calls).toHaveLength(2);
  });

  it('drops offers that do not exist or repeat, and keeps the rest', async () => {
    const { authorized, lines } = setup(
      llm(
        answering({
          sections: [
            { type: 'featuredOffer', headline: 'Made up', offerId: 'offer-yacht' },
            { type: 'offerList', title: 'Yours', offerIds: ['offer-yacht', 'offer-coffee'] },
            { type: 'featuredOffer', headline: 'Again', offerId: 'offer-coffee' },
          ],
        }).provider,
      ),
    );
    const screen = await read(await authorized(PATH));
    expect(screen.source).toBe('llm');
    expect(JSON.stringify(screen)).not.toMatch(/yacht|Made up|Again/);
    expect(screen.elements.root?.children).toEqual(['s0', 'card:offer-coffee']);
    expect(lines.find((line) => line.dropped)).toMatchObject({ dropped: 3 });
  });

  it('serves the template when no offer the model named exists', async () => {
    const only = { type: 'featuredOffer', headline: 'Made up', offerId: 'offer-yacht' };
    const { authorized, lines } = setup(llm(answering({ sections: [only] }).provider));
    expect((await read(await authorized(PATH))).source).toBe('fallback');
    expect(reasons(lines)).toEqual(['empty_output']);
  });

  it.each([
    ['rate_limited', () => geminiError(429)],
    ['provider_error', () => geminiError(500)],
    ['invalid_output', () => geminiReply('Sure! Here is your screen.')],
  ])('serves the template and logs "%s" from Gemini', async (reason, answer) => {
    const provider = createGeminiProvider({
      apiKey: FAKE_KEY,
      model: 'gemini-3.5-flash-lite',
      fetch: async () => answer(),
    });
    const { authorized, lines } = setup(llm(provider));
    expect((await read(await authorized(PATH))).source).toBe('fallback');
    expect(reasons(lines)).toEqual([reason]);
    expect(JSON.stringify(lines)).not.toContain(FAKE_KEY);
  });

  it('serves the template when the API key is missing', async () => {
    const provider = createGeminiProvider({ apiKey: undefined, model: 'gemini-3.5-flash-lite' });
    const { authorized, lines } = setup(llm(provider));
    expect((await read(await authorized(PATH))).source).toBe('fallback');
    expect(reasons(lines)).toEqual(['missing_api_key']);
  });

  it.each<[string, unknown]>([
    ['off', { 'llm.screens': { default: 'off' } }],
    ['missing', {}],
  ])('does not call the model when the flag is %s', async (_name, flags) => {
    const model = answering({ sections: [greeting] });
    const { authorized, writeFlags, lines } = setup(llm(model.provider));
    writeFlags(flags);
    expect((await read(await authorized(PATH))).source).toBe('fallback');
    expect(model.calls).toHaveLength(0);
    expect(reasons(lines)).toEqual(['flag_off']);
  });

  it('does not call the model when offers cannot be loaded', async () => {
    const model = answering({ sections: [greeting] });
    const { authorized, java, lines } = setup(llm(model.provider));
    java.down.add('offers');
    expect((await read(await authorized(PATH))).source).toBe('fallback');
    expect(model.calls).toHaveLength(0);
    expect(reasons(lines)).toEqual(['data_unavailable']);
  });

  it.each<[string, unknown]>([
    ['garbage', 'not sections'],
    ['an extra field', { sections: [{ ...greeting, url: 'x' }] }],
    ['an unknown offer', { sections: [{ type: 'featuredOffer', headline: 'h', offerId: 'x' }] }],
  ])('ignores a cache entry holding %s and asks again', async (_name, stored) => {
    const model = answering({ sections: [greeting] });
    const cache = { get: async () => stored, set: async () => {} };
    const { authorized, lines } = setup(llm(model.provider, cache));
    expect((await read(await authorized(PATH))).source).toBe('llm');
    expect(model.calls).toHaveLength(1);
    expect(lines.some((line) => line.msg === 'ignored a bad cache entry')).toBe(true);
  });

  it('works while the cache is down', async () => {
    const down = async () => {
      throw new Error('cache down');
    };
    const model = answering({ sections: [greeting] });
    const { authorized } = setup(llm(model.provider, { get: down, set: down }));
    expect((await read(await authorized(PATH))).source).toBe('llm');
  });
});
