import { Screen } from '@sdui/schema';
import { describe, expect, it } from 'vitest';
import { issueToken } from '../auth/jwt.js';
import { jwt, setup } from '../test-app.fixtures.js';
import { bucket, pickVariant } from './json-file-provider.js';

const users = Array.from({ length: 2000 }, (_, i) => `user-${i}`);
const half = { default: 'a', rollout: { b: 50 } };
const inB = (share: number) =>
  users.filter((user) => pickVariant({ default: 'a', rollout: { b: share } }, 'f', user) === 'b');

describe('percentage rollout (CAP-5)', () => {
  it('is sticky and gives about half of many users the variant', () => {
    for (const user of users.slice(0, 50)) {
      expect(pickVariant(half, 'f', user)).toBe(pickVariant(half, 'f', user));
    }
    expect(inB(50).length).toBeGreaterThan(900);
    expect(inB(50).length).toBeLessThan(1100);
  });

  it('only adds users when the share grows', () => {
    const later = new Set(inB(60));
    expect(inB(30).every((user) => later.has(user))).toBe(true);
    expect(inB(0)).toEqual([]);
    expect(inB(100)).toHaveLength(users.length);
  });

  it('spreads each flag differently', () => {
    expect(bucket('one', 'user-1')).not.toBe(bucket('two', 'user-1'));
  });
});

describe('home variant from the flag file', () => {
  function rollout() {
    const context = setup();
    const rev = async (user: string) => {
      const response = await context.authorized('/v1/screens/home', {
        headers: { authorization: `Bearer ${await issueToken(jwt, user)}` },
      });
      return Screen.parse(await response.json()).rev;
    };
    const revs = () => Promise.all(users.slice(0, 60).map(rev));
    return { ...context, rev, revs };
  }

  // Hundreds of requests: under a full parallel test run it can need more than the 5 s default.
  it('flips to 50% and back on the next request, with no restart', async () => {
    const { writeFlags, revs } = rollout();
    expect(new Set(await revs())).toEqual(new Set(['home-2']));

    writeFlags({ 'home.variant': half });
    const split = await revs();
    expect(new Set(split)).toEqual(new Set(['home-2', 'home-2-b']));
    expect(await revs()).toEqual(split);

    writeFlags({ 'home.variant': { default: 'a', rollout: { b: 0 } } });
    expect(new Set(await revs())).toEqual(new Set(['home-2']));
  }, 20_000);

  it.each<[string, unknown]>([
    ['broken JSON', '{'],
    ['a share over 100', { 'home.variant': { default: 'a', rollout: { b: 101 } } }],
    ['shares adding to over 100', { 'home.variant': { default: 'a', rollout: { a: 60, b: 60 } } }],
    ['a missing flag', {}],
    ['an unknown variant', { 'home.variant': { default: 'z' } }],
  ])('serves the default variant and logs on %s', async (_name, content) => {
    const { writeFlags, rev, lines } = rollout();
    writeFlags(content);
    expect(await rev('user-1')).toBe('home-2');
    expect(lines.some((line) => line.level === 50 && line.flagKey === 'home.variant')).toBe(true);
  });
});
