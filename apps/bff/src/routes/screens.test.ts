import { ROUTES, Screen } from '@sdui/schema';
import { describe, expect, it } from 'vitest';
import { setup } from '../test-app.fixtures.js';

const text = (screen: Screen, id: string) => screen.spec.elements[id]?.props.text;
const read = async (response: Response) => Screen.parse(await response.json());

describe('GET /v1/screens/:id', () => {
  it.each(ROUTES)('serves a valid private "%s" screen', async (id) => {
    const response = await setup().authorized(`/v1/screens/${id}?offerId=offer-coffee`);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-cache');
    expect(response.headers.get('vary')).toContain('Authorization, X-SDUI-Caps, X-SDUI-Schema');
    expect((await read(response)).screenId).toBe(id);
  });

  it.each(['nope', '__proto__', 'constructor'])('answers 404 for "%s"', async (id) => {
    expect((await setup().authorized(`/v1/screens/${id}`)).status).toBe(404);
  });

  it('shows a KV edit on the next request, and section order too (OKR-3)', async () => {
    const { authorized, writeKv } = setup();
    writeKv({ home: { copy: { greeting: 'Hello {name}' } } });
    const first = await read(await authorized('/v1/screens/home'));
    expect(text(first, 'greeting')).toBe('Hello Asha');
    expect(first.spec.elements.root?.children?.[0]).toBe('greeting');

    writeKv({ home: { sections: ['profile', 'greeting'], copy: { greeting: 'Hi {name}' } } });
    const second = await read(await authorized('/v1/screens/home'));
    expect(text(second, 'greeting')).toBe('Hi Asha');
    expect(second.spec.elements.root?.children).toEqual(['profile-button', 'greeting']);
  });

  it.each([
    ['broken JSON', '{'],
    ['not an object', '[1]'],
    ['an unknown section', { home: { sections: ['ads'] } }],
    ['a repeated section', { home: { sections: ['offers', 'offers'] } }],
    ['a misspelt copy key', { home: { copy: { greting: 'x' } } }],
    ['empty copy', { home: { copy: { greeting: '  ' } } }],
  ])('serves the default and logs on %s', async (_name, content) => {
    const { authorized, writeKv, lines } = setup();
    writeKv(content);
    const screen = await read(await authorized('/v1/screens/home'));
    expect(text(screen, 'greeting')).toBe('Welcome back, Asha');
    expect(lines.some((line) => line.level === 50 && line.screenId === 'home')).toBe(true);
  });

  it('keeps an offer that has only the required fields', async () => {
    const { authorized, java } = setup();
    java.offers = [{ id: 'bare', title: 'Bare', description: 'x' }];
    const screen = await read(await authorized('/v1/screens/offers'));
    expect(screen.spec.elements['card:bare']?.props.title).toBe('Bare');
  });

  it('survives bad offers: drops or trims them, and logs', async () => {
    const { authorized, java, lines } = setup();
    java.offers = [
      { id: 'empty-title', title: '', description: 'x' },
      { id: 'off-cdn', title: 'Off CDN', description: '', imageUrl: 'https://evil.test/a.png' },
      { id: 'twice', title: 'First', description: 'x' },
      { id: 'twice', title: 'Second', description: 'x' },
      { id: '../admin', title: 'Bad id', description: 'x' },
      null,
    ];
    const screen = await read(await authorized('/v1/screens/offers'));
    const cards = Object.values(screen.spec.elements).filter((node) => node.type === 'OfferCardV2');
    expect(cards.map((node) => node.props.title)).toEqual(['Off CDN', 'First']);
    expect(cards[0]?.props).not.toHaveProperty('imageUrl');
    expect(cards[0]?.props).not.toHaveProperty('description');
    expect(lines.filter((line) => line.level === 40).length).toBeGreaterThanOrEqual(4);
  });

  it('still serves the screen when Java is down', async () => {
    const { authorized, java } = setup();
    java.status = 503;
    const screen = await read(await authorized('/v1/screens/home'));
    expect(text(screen, 'greeting')).toBe('Welcome back');
    expect(screen.spec.elements['offers-empty']?.props.title).toBe('Offers are unavailable');
  });

  it.each(['', 'missing', '..', 'a/b'])('says an offer "%s" is not found', async (offerId) => {
    const { authorized, java } = setup();
    const query = new URLSearchParams({ offerId });
    const screen = await read(await authorized(`/v1/screens/offerDetail?${query}`));
    expect(screen.spec.elements['offer-missing']?.props.title).toBe('Offer not found');
    expect(java.calls.every((call) => /^\/offers\/missing$/.test(call.path))).toBe(true);
  });
});
