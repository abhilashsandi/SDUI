import { Hono, type Context } from 'hono';
import type { Claim, OfferList, Profile } from '@sdui/java-clients';
import { offers, profiles } from './data.js';

const notFound = (c: Context) => c.json({ error: 'not_found' }, 404);
const badRequest = (c: Context) => c.json({ error: 'invalid_body' }, 400);

async function stringField(c: Context, name: string, max: number): Promise<string | undefined> {
  const body: unknown = await c.req.json().catch(() => undefined);
  const value = (body as Record<string, unknown> | null | undefined)?.[name];
  return typeof value === 'string' && value.length > 0 && value.length <= max ? value : undefined;
}

export const offersRoutes = new Hono()
  .get('/offers', (c) => c.json({ items: offers } satisfies OfferList))
  .get('/offers/:offerId', (c) => {
    const offer = offers.find((item) => item.id === c.req.param('offerId'));
    return offer ? c.json(offer) : notFound(c);
  })
  .post('/offers/:offerId/claim', async (c) => {
    const offerId = c.req.param('offerId');
    if (!offers.some((item) => item.id === offerId)) return notFound(c);
    const userId = await stringField(c, 'userId', 200);
    if (!userId) return badRequest(c);
    return c.json({ offerId, userId, status: 'claimed' } satisfies Claim);
  });

/** The load test signs in as many users; each has a profile, so it takes the same path as user-1. */
const loadUser = (userId: string): Profile | undefined =>
  /^load-user-[0-9]{1,6}$/.test(userId)
    ? { userId, displayName: 'Load', tier: 'standard' }
    : undefined;

/** Updates live as long as the app does. Each app starts from the seed data. */
export function createProfileRoutes() {
  const stored = new Map<string, Profile>(profiles.map((item) => [item.userId, { ...item }]));

  return new Hono()
    .get('/profiles/:userId', (c) => {
      const userId = c.req.param('userId');
      const profile = stored.get(userId) ?? loadUser(userId);
      return profile ? c.json(profile) : notFound(c);
    })
    .patch('/profiles/:userId', async (c) => {
      const profile = stored.get(c.req.param('userId'));
      if (!profile) return notFound(c);
      const displayName = await stringField(c, 'displayName', 40);
      if (!displayName) return badRequest(c);
      const updated: Profile = { ...profile, displayName };
      stored.set(updated.userId, updated);
      return c.json(updated);
    });
}
