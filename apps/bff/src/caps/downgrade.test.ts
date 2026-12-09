import { COMPONENT_TYPES, Screen } from '@sdui/schema';
import { createCapsManifest } from '@sdui/schema/caps';
import { describe, expect, it } from 'vitest';
import { defaultContent } from '../content/load.js';
import { buildHome } from '../templates/home.js';
import { assembleScreen, node, type Node } from '../templates/node.js';
import { fullOffer, profile } from '../templates/templates.fixtures.js';
import { downgrade } from './downgrade.js';
import { BASELINE } from './registry.js';

const full = createCapsManifest(COMPONENT_TYPES);
const without = (...types: string[]) =>
  createCapsManifest(COMPONENT_TYPES.filter((type) => !types.includes(type)));
const home = Screen.parse(buildHome({ profile, offers: [fullOffer] }, defaultContent('home')));

const text = (id: string) => node(id, 'Text', { text: id });
const image = (id: string) => node(id, 'Image', { url: 'https://cdn.example.com/a.png', alt: '' });
const stack = (id: string, children: string[]) => node(id, 'Stack', {}, { children });
/** A screen with one section made of the given nodes; the first is the child of the root. */
const screenOf = (first: Node, ...others: Node[]) =>
  Screen.parse(assembleScreen('test', '1', [{ children: [first.id], nodes: [first, ...others] }]));

function ok(screen: Screen, manifest = without('Image')): Screen {
  const result = downgrade(screen, manifest);
  if (result.status !== 'ok') throw new Error(result.status);
  return Screen.parse(result.screen);
}

describe('downgrade (CAP-6, INV-6)', () => {
  it('changes nothing for the baseline or a client that supports everything, and does not mutate', () => {
    const before = structuredClone(home);
    expect(ok(home, full)).toEqual(home);
    expect(ok(home, BASELINE)).toEqual(home);
    expect(home).toEqual(before);
  });

  it('leaves out offer cards for a client without them', () => {
    const result = ok(home, without('OfferCardV2'));
    expect(result.spec.elements['card:offer-coffee']).toBeUndefined();
    expect(result.spec.elements.root?.children).not.toContain('card:offer-coffee');
  });

  it('drops an unsupported element inside a nested stack', () => {
    const result = ok(screenOf(stack('box', ['picture', 'words']), image('picture'), text('words')));
    expect(Object.keys(result.spec.elements).sort()).toEqual(['box', 'root', 'words']);
    expect(result.spec.elements.box?.children).toEqual(['words']);
  });

  it('keeps supported siblings and leaves state alone', () => {
    const screen = Screen.parse(
      assembleScreen('test', '1', [{ children: ['picture', 'words'], nodes: [image('picture'), text('words')] }], { a: 1 }),
    );
    const result = ok(screen);
    expect(result.spec.elements.root?.children).toEqual(['words']);
    expect(result.spec.state).toEqual({ a: 1 });
  });

  it('asks for an update when the root cannot be shown or the schema is newer', () => {
    expect(downgrade(home, without('Stack')).status).toBe('update_required');
    expect(downgrade(home, createCapsManifest(COMPONENT_TYPES, 1)).status).toBe('update_required');
  });
});
