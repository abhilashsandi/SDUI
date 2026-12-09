import { Screen } from '@sdui/schema';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setup } from '../test-app.fixtures.js';

type Context = ReturnType<typeof setup>;

async function home(context: Context, query = '') {
  const response = await context.authorized(`/v1/screens/home${query}`);
  expect(response.status).toBe(200);
  const screen = Screen.parse(await response.json());
  return {
    greeting: screen.spec.elements.greeting?.props.text,
    offers: screen.spec.elements['card:offer-coffee'] ? 'shown' : 'degraded',
  };
}

const healthy = { greeting: 'Welcome back, Asha', offers: 'shown' };
const noOffers = { greeting: 'Welcome back, Asha', offers: 'degraded' };
const noProfile = { greeting: 'Welcome back', offers: 'shown' };
const offerCalls = (context: Context) =>
  context.java.calls.filter((call) => call.path === '/offers').length;

describe('section resilience (CAP-7)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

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
    // The breaker reads the clock to decide when to retry. Only the clock is faked, so time passes
    // when the test says so, however slow the machine is.
    vi.useFakeTimers({ toFake: ['Date'] });
    const context = setup({ resilience: { timeoutMs: 5000, failureThreshold: 3, resetMs: 100 } });
    context.java.down.add('offers');
    for (let i = 0; i < 3; i += 1) expect(await home(context)).toEqual(noOffers);
    expect(context.lines.some((line) => line.msg === 'circuit opened')).toBe(true);

    // Open: the service is not called, even though it is back.
    context.java.down.clear();
    expect(await home(context)).toEqual(noOffers);
    expect(offerCalls(context)).toBe(3);

    vi.setSystemTime(Date.now() + 150);
    expect(await home(context)).toEqual(healthy);
    expect(context.lines.some((line) => line.msg === 'circuit closed')).toBe(true);
  });

  it('does not count a missing profile or offer against the service', async () => {
    const context = setup();
    for (let i = 0; i < 5; i += 1) {
      await context.authorized('/v1/screens/offerDetail?offerId=missing');
    }
    const response = await context.authorized('/v1/screens/offerDetail?offerId=offer-coffee');
    expect(Screen.parse(await response.json()).spec.elements['offer-title']).toBeDefined();
  });

  it('ignores fault injection without the dev tools', async () => {
    expect(await home(setup({ devTools: false }), '?fail=offers&lat=profile:900')).toEqual(healthy);
  });
});
