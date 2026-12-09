import { COMPONENT_TYPES, Screen } from '@sdui/schema';
import { describe, expect, it } from 'vitest';
import { createMemoryCacheStore } from '../adapters/cache-store.js';
import { contentSchemas } from '../content/schema.js';
import { compose } from './compose.js';
import { createGeminiProvider } from './gemini-provider.js';
import { FAKE_KEY, geminiReply } from './llm.fixtures.js';
import { OUTPUT_JSON_SCHEMA } from './prompt.js';
import type { LlmInput } from './provider.js';
import { ModelOutput, Section } from './sections.js';

const every: Section[] = [
  { type: 'greeting', salutation: 'Hi', subtitle: 'Welcome' },
  { type: 'hero', title: 'Big news', subtitle: 'Read on' },
  { type: 'featuredOffer', headline: 'Pick', offerId: 'a' },
  { type: 'offerList', title: 'More', offerIds: ['b'] },
  { type: 'infoBanner', message: 'Note', tone: 'warning' },
  { type: 'ctaRow', buttons: [{ label: 'Offers', route: 'offers' }] },
  { type: 'profilePrompt', message: 'Update', buttonLabel: 'Profile' },
  { type: 'emptyState', title: 'Nothing else' },
];
const input = {
  screenId: 'home',
  rev: 'r',
  offers: [
    { id: 'a', title: 'A' },
    { id: 'b', title: 'B' },
  ],
  profile: undefined,
  copy: contentSchemas.home.parse({}).copy,
};

describe('compose', () => {
  it('turns each of the eight section types into a valid screen, deterministically', () => {
    expect(new Set(every.map((section) => section.type)).size).toBe(Section.options.length);
    const screen = Screen.parse(compose(every, input));
    expect(screen.source).toBe('llm');
    expect(compose(every, input)).toEqual(screen);
    const types = Object.values(screen.spec.elements).map((node) => node.type);
    expect(types.every((type) => COMPONENT_TYPES.includes(type))).toBe(true);
    expect(screen.spec.elements.s0?.props.title).toBe('Hi');
  });

  it('stays valid when the same type repeats and ids are unknown', () => {
    const twice = [...every.slice(0, 4), ...every.slice(0, 4)];
    expect(() => Screen.parse(compose(twice, { ...input, offers: [] }))).not.toThrow();
    expect(() => Screen.parse(compose(twice, input))).not.toThrow();
  });
});

describe('Gemini provider', () => {
  const asked: LlmInput = { screenId: 'home', segment: 'new', locale: 'en', offers: [] };

  it('asks for structured output, with the key in a header only', async () => {
    const sent: { url: string; headers: Headers; body: string }[] = [];
    const provider = createGeminiProvider({
      apiKey: FAKE_KEY,
      model: 'gemini-3.5-flash-lite',
      fetch: async (url, init) => {
        sent.push({
          url: String(url),
          headers: new Headers(init?.headers),
          body: String(init?.body),
        });
        return geminiReply('{"sections":[{"type":"emptyState","title":"None"}]}');
      },
    });
    const output = await provider.generate(asked, new AbortController().signal);
    expect(ModelOutput.parse(output).sections).toHaveLength(1);
    expect(sent[0]?.url).toContain('gemini-3.5-flash-lite:generateContent');
    expect(sent[0]?.url).not.toContain(FAKE_KEY);
    expect(sent[0]?.headers.get('x-goog-api-key')).toBe(FAKE_KEY);
    const body = JSON.parse(sent[0]?.body ?? '{}');
    expect(body.generationConfig.responseMimeType).toBe('application/json');
    expect(body.generationConfig.responseJsonSchema).toEqual(OUTPUT_JSON_SCHEMA);
    expect(body.generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'minimal' });
  });

  it('stops the request when the signal aborts, without retrying', async () => {
    let calls = 0;
    const controller = new AbortController();
    const provider = createGeminiProvider({
      apiKey: FAKE_KEY,
      model: 'gemini-3.5-flash-lite',
      fetch: (_url, init) =>
        new Promise((_resolve, reject) => {
          calls += 1;
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
          controller.abort();
        }),
    });
    await expect(provider.generate(asked, controller.signal)).rejects.toMatchObject({
      reason: 'timeout',
    });
    expect(calls).toBe(1);
  });

  it('offers the model no field for a URL, image, action or node', () => {
    const schema = JSON.stringify(OUTPUT_JSON_SCHEMA);
    expect(schema).not.toMatch(/oneOf|"const"|url|image|action|"children"/i);
  });
});

describe('in-memory cache', () => {
  it('expires entries and forgets the oldest when full', async () => {
    let now = 0;
    const cache = createMemoryCacheStore({ maxEntries: 2, now: () => now });
    await cache.set('a', 1, 10);
    await cache.set('b', 2, 10);
    await cache.set('c', 3, 10);
    expect([await cache.get('a'), await cache.get('b'), await cache.get('c')]).toEqual([
      undefined,
      2,
      3,
    ]);
    now = 10_000;
    expect(await cache.get('b')).toBeUndefined();
  });
});
