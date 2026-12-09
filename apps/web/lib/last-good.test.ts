import type { AsyncStorage } from '@tanstack/query-persist-client-core';
import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { UpdateRequiredError, type BffClient } from './api';
import { createLastGood } from './last-good';
import { screenQuery } from './screen-query';

const screen = {
  schemaVersion: 2,
  screenId: 'home',
  rev: '1',
  source: 'template',
  presentation: 'screen',
  maxAgeSec: 60,
  spec: { root: 'root', elements: {} },
};

const token = (sub: string) => `x.${Buffer.from(JSON.stringify({ sub })).toString('base64url')}.y`;
const later = () => new Promise((resolve) => setTimeout(resolve, 10));

function memory() {
  const items = new Map<string, string>();
  const storage: AsyncStorage<string> = {
    getItem: (key) => items.get(key),
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
    entries: () => [...items],
  };
  return { items, storage };
}

/** One visit: a fresh query client, as after a page load. */
function visit(
  storage: AsyncStorage<string>,
  who: { user?: string; caps?: string; signedIn?: string; respond?: () => Response } = {},
) {
  const { user = 'user-1', caps = 'hash', respond = () => Response.json(screen) } = who;
  const signedIn = who.signedIn ?? user;
  const fetcher = vi.fn<typeof fetch>(async () => respond());
  const bff: BffClient = {
    baseUrl: 'http://bff.test',
    capsHash: caps,
    token: () => token(signedIn),
    fetcher,
  };
  const query = screenQuery({
    bff,
    userId: user,
    route: 'home',
    params: {},
    lastGood: createLastGood(storage),
  });
  const client = new QueryClient();
  return { fetcher, load: () => client.fetchQuery({ ...query, retry: false }) };
}

const offline = (): never => {
  throw new TypeError('fetch failed');
};

describe('last-good screen (CAP-7)', () => {
  async function saved() {
    const { items, storage } = memory();
    await visit(storage).load();
    await later();
    expect(items.size).toBe(1);
    return { items, storage };
  }

  it('is restored when the BFF cannot be reached, and a fresh one is still tried', async () => {
    const { storage } = await saved();
    const next = visit(storage, { respond: offline });
    expect(await next.load()).toEqual(screen);
    await later();
    expect(next.fetcher).toHaveBeenCalled();
  });

  it.each([
    ['another user (INV-12)', { user: 'user-2' }],
    ['another build', { caps: 'other' }],
  ])('is never restored for %s', async (_name, who) => {
    const { storage } = await saved();
    await expect(visit(storage, { ...who, respond: offline }).load()).rejects.toThrow('fetch');
  });

  it('is not saved under one user when another’s token fetched it', async () => {
    const { items, storage } = memory();
    await expect(visit(storage, { signedIn: 'user-2' }).load()).rejects.toThrow('user changed');
    await later();
    expect(items.size).toBe(0);
  });

  it('is not saved for update_required', async () => {
    const { items, storage } = memory();
    const respond = () =>
      Response.json({ schemaVersion: 2, status: 'update_required', screenId: 'home' });
    await expect(visit(storage, { respond }).load()).rejects.toBeInstanceOf(UpdateRequiredError);
    await later();
    expect(items.size).toBe(0);
  });

  it('throws away a stored entry that is not a screen', async () => {
    const { items, storage } = await saved();
    for (const [key, value] of items) items.set(key, value.replace('"root":"root"', '"root":1'));
    await expect(visit(storage, { respond: offline }).load()).rejects.toThrow('fetch');
    expect(items.size).toBe(0);
  });
});
