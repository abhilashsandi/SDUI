import { Screen } from '@sdui/schema';
import { describe, expect, it } from 'vitest';
import { setup } from '../test-app.fixtures.js';

type Context = ReturnType<typeof setup>;

async function home(context: Context, query = '') {
  const response = await context.authorized(`/v1/screens/home${query}`);
  expect(response.status).toBe(200);
  const screen = Screen.parse(await response.json());
  return {
    greeting: screen.elements.greeting?.props.text,
    offers: screen.elements['card:offer-coffee'] ? 'shown' : 'degraded',
  };
}

const healthy = { greeting: 'Welcome back, Asha', offers: 'shown' };
const noOffers = { greeting: 'Welcome back, Asha', offers: 'degraded' };
const noProfile = { greeting: 'Welcome back', offers: 'shown' };
const offerCalls = (context: Context) =>
  context.java.calls.filter((call) => call.path === '/offers').length;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('section resilience (CAP-7)', () => {
  it.each([
    ['?fail=offers', noOffers],
    ['?fail=profile', noProfile],
  ])('degrades only the failing section for %s', async (query, expected) => {
    expect(await home(setup(), query)).toEqual(expected);
  });

  it('falls back within the section timeout when a backend is slow', async () => {
    const context = setup({ resilience: { timeoutMs: 50, failureThreshold: 3, resetMs: 100 } });
    const start = performance.now();
    expect(await home(context, '?lat=offers:900')).toEqual(noOffers);
    expect(performance.now() - start).toBeLessThan(500);
    expect(context.lines.some((line) => line.section === 'offers' && line.level === 50)).toBe(true);
  });

  it('opens the breaker after repeated failures, then recovers', async () => {
    const context = setup();
    context.java.down.add('offers');
    for (let i = 0; i < 3; i += 1) expect(await home(context)).toEqual(noOffers);
    expect(context.lines.some((line) => line.msg === 'circuit opened')).toBe(true);

    // Open: the service is not called, even though it is back.
    context.java.down.clear();
    expect(await home(context)).toEqual(noOffers);
    expect(offerCalls(context)).toBe(3);

    await wait(150);
    expect(await home(context)).toEqual(healthy);
    expect(context.lines.some((line) => line.msg === 'circuit closed')).toBe(true);
  });

  it('does not count a missing profile or offer against the service', async () => {
    const context = setup();
    for (let i = 0; i < 5; i += 1) {
      await context.authorized('/v1/screens/offerDetail?offerId=missing');
    }
    const response = await context.authorized('/v1/screens/offerDetail?offerId=offer-coffee');
    expect(Screen.parse(await response.json()).elements['offer-title']).toBeDefined();
  });

  it('ignores fault injection without the dev tools', async () => {
    expect(await home(setup({ devTools: false }), '?fail=offers&lat=profile:900')).toEqual(healthy);
  });
});
