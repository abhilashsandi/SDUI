import { COMPONENT_TYPES, Screen, UpdateRequired } from '@sdui/schema';
import { createCapsManifest } from '@sdui/schema/caps';
import { describe, expect, it } from 'vitest';
import { BASELINE } from '../caps/registry.js';
import { FULL_CAPS, setup } from '../test-app.fixtures.js';

const types = async (response: Response) =>
  Object.values(Screen.parse(await response.json()).spec.elements).map((node) => node.type);
const withCaps = (hash: string) => ({ headers: { 'x-sdui-caps': hash } });

/** A client without OfferCardV2, and one built for schema version 1. */
const noCards = createCapsManifest(COMPONENT_TYPES.filter((type) => type !== 'OfferCardV2'));
const versionOne = createCapsManifest(COMPONENT_TYPES, 1);
const known = [noCards, versionOne];
const registry = { find: async (hash: string) => known.find((item) => item.hash === hash) };

describe('capability negotiation (CAP-6)', () => {
  it('leaves out components a client does not have', async () => {
    const { authorized } = setup({ caps: registry });
    const served = await types(await authorized('/v1/screens/home', withCaps(noCards.hash)));
    expect(served).not.toContain('OfferCardV2');
    expect(served).toContain('Text');
    expect(await types(await authorized('/v1/screens/home', withCaps(FULL_CAPS)))).toContain(
      'OfferCardV2',
    );
  });

  it.each(['', 'f'.repeat(64), '../../package'])(
    'serves the baseline and logs for caps "%s"',
    async (hash) => {
      const { authorized, lines } = setup();
      const served = await types(await authorized('/v1/screens/home', withCaps(hash)));
      expect(served).toContain('OfferCardV2');
      expect(lines.some((line) => String(line.msg).includes('serving the baseline'))).toBe(true);
    },
  );

  it('asks a client built for an older schema to update (INV-7)', async () => {
    const { authorized } = setup({ caps: registry });
    const response = await authorized('/v1/screens/profile', withCaps(versionOne.hash));
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('etag')).toBeNull();
    expect(UpdateRequired.parse(await response.json())).toEqual({
      schemaVersion: 2,
      status: 'update_required',
      screenId: 'profile',
    });
  });
});

describe('GET /v1/admin/preview/:id', () => {
  it('renders the asked variant, downgraded to the asked caps', async () => {
    const { authorized } = setup();
    const response = await authorized(`/v1/admin/preview/home?variant=b&caps=${BASELINE.hash}`);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const screen = Screen.parse(await response.json());
    expect(screen.rev).toBe('home-2-b');
    expect(Object.values(screen.spec.elements).map((node) => node.type)).toContain('OfferCardV2');
  });

  it('refuses an unknown screen or variant', async () => {
    const { authorized } = setup();
    expect((await authorized('/v1/admin/preview/nope')).status).toBe(404);
    expect((await authorized('/v1/admin/preview/home?variant=z')).status).toBe(400);
    expect((await authorized('/v1/admin/preview/offers?variant=b')).status).toBe(400);
  });

  it('needs a token in development and does not exist outside it', async () => {
    expect((await setup().app.request('/v1/admin/preview/home')).status).toBe(401);
    const production = setup({ devTools: false });
    expect((await production.app.request('/v1/admin/preview/home')).status).toBe(404);
    expect((await production.authorized('/v1/admin/preview/home')).status).toBe(404);
  });
});
