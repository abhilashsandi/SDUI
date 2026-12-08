import { COMPONENT_TYPES, Screen, type Node } from '@sdui/schema';
import { createCapsManifest } from '@sdui/schema/caps';
import { describe, expect, it } from 'vitest';
import { defaultContent } from '../content/load.js';
import { buildHome } from '../templates/home.js';
import { assembleScreen, node } from '../templates/node.js';
import { fullOffer, profile } from '../templates/templates.fixtures.js';
import { downgrade } from './downgrade.js';
import { BASELINE } from './registry.js';

const full = createCapsManifest(COMPONENT_TYPES);
const without = (...types: string[]) =>
  createCapsManifest(COMPONENT_TYPES.filter((type) => !types.includes(type)));
const home = Screen.parse(buildHome({ profile, offers: [fullOffer] }, defaultContent('home')));

const text = (id: string, extras: Partial<Node> = {}) => ({
  ...node(id, 'Text', { text: id }),
  ...extras,
});
/** A screen with one section made of the given nodes; the first is the child of the root. */
const screenOf = (first: Node, ...others: Node[]) =>
  Screen.parse(
    assembleScreen('test', '1', [{ children: [first.id], nodes: [first, ...others] }]),
  );
const image = (id: string, extras: Partial<Node> = {}): Node => ({
  ...node(id, 'Image', { url: 'https://cdn.example.com/a.png', alt: '' }),
  ...extras,
});

function ok(screen: Screen, manifest = without('Image')): Screen {
  const result = downgrade(screen, manifest);
  if (result.status !== 'ok') throw new Error(result.status);
  return Screen.parse(result.screen);
}

describe('downgrade (CAP-6, INV-6)', () => {
  it('replaces offer cards with their v1 fallbacks for the baseline', () => {
    const result = ok(home, BASELINE);
    expect(result.elements.root?.children).toContain('card-v1:offer-coffee');
    expect(result.elements['card:offer-coffee']).toBeUndefined();
    expect(Object.values(result.elements).map((item) => item.type)).not.toContain('OfferCardV2');
  });

  it('changes nothing for a client that supports everything, and does not mutate', () => {
    const before = structuredClone(home);
    expect(ok(home, full)).toEqual(home);
    ok(home, BASELINE);
    expect(home).toEqual(before);
  });

  it('drops an unsupported node without a fallback, along with its subtree', () => {
    const screen = screenOf(image('picture'));
    const result = ok(screen);
    expect(Object.keys(result.elements)).toEqual(['root']);
    expect(result.elements.root?.children).toEqual([]);
  });

  it('drops an unusable fallback of a supported node', () => {
    const result = ok(screenOf(text('main', { fallback: 'spare' }), image('spare')));
    expect(result.elements.main).not.toHaveProperty('fallback');
    expect(result.elements.spare).toBeUndefined();
  });

  it('follows a chain of fallbacks', () => {
    const screen = screenOf(
      image('first', { fallback: 'second', critical: true }),
      image('second', { fallback: 'third' }),
      text('third'),
    );
    expect(ok(screen).elements.root?.children).toEqual(['third']);
  });

  it.each<[string, Screen]>([
    ['it has no fallback', screenOf(image('a', { critical: true }))],
    ['its fallback is unsupported', screenOf(image('a', { critical: true, fallback: 'b' }), image('b'))],
    [
      'it sits inside a dropped node',
      screenOf(
        { ...node('a', 'EmptyState', { title: 'x' }), children: ['b'] },
        text('b', { critical: true }),
      ),
    ],
  ])('requires an update when a critical node is unsupported and %s', (_name, screen) => {
    expect(downgrade(screen, without('Image', 'EmptyState'))).toEqual({
      status: 'update_required',
    });
  });

  it('requires an update for an unsupported root or an older schema', () => {
    expect(downgrade(home, without('Stack')).status).toBe('update_required');
    expect(downgrade(home, { ...full, schemaVersion: 0 }).status).toBe('update_required');
  });
});
