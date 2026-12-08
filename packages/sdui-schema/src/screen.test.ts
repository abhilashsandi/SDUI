import { describe, expect, it } from 'vitest';
import { Node } from './node.js';
import { Screen, ScreenEnvelope } from './screen.js';
import { SCHEMA_VERSION } from './version.js';

type Elements = Record<string, Record<string, unknown>>;

const text = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  type: 'Text',
  props: { text: id },
  ...extra,
});
const stack = (id: string, children: string[]) => ({ id, type: 'Stack', props: {}, children });

const screen = (elements: Elements, root = 'root') => ({
  schemaVersion: SCHEMA_VERSION,
  screenId: 'test',
  rev: '1',
  source: 'template',
  presentation: 'screen',
  root,
  elements,
  maxAgeSec: 0,
});

describe('Screen', () => {
  it('accepts a flat spec whose fallback target is in no children list', () => {
    const elements = {
      root: stack('root', ['a']),
      a: text('a', { fallback: 'b', on: { press: { type: 'reload' } } }),
      b: text('b'),
    };
    expect(Screen.safeParse(screen(elements)).success).toBe(true);
  });

  it.each<[string, Elements]>([
    ['a missing root', { a: text('a') }],
    ['a dangling child', { root: stack('root', ['gone']) }],
    ['a dangling fallback', { root: text('root', { fallback: 'gone' }) }],
    ['a prototype key as child', { root: stack('root', ['toString']) }],
    ['a key differing from the id', { root: text('other') }],
    ['a self cycle', { root: stack('root', ['root']) }],
    ['a child cycle', { root: stack('root', ['a']), a: stack('a', ['root']) }],
    ['a fallback cycle', { root: text('root', { fallback: 'a' }), a: stack('a', ['root']) }],
    ['a cycle away from the root', { root: text('root'), a: stack('a', ['a']) }],
  ])('rejects %s (INV-14)', (_name, elements) => {
    expect(Screen.safeParse(screen(elements)).success).toBe(false);
  });

  it('rejects one node shared by two parents (tree only)', () => {
    const elements = {
      root: stack('root', ['a', 'b']),
      a: stack('a', ['c']),
      b: stack('b', ['c']),
      c: text('c'),
    };
    expect(Screen.safeParse(screen(elements)).success).toBe(false);
  });

  it('reports bad props with their path', () => {
    const result = Screen.safeParse(screen({ root: { ...text('root'), props: { text: 1 } } }));
    expect(result.error?.issues[0]?.path).toEqual(['elements', 'root', 'props', 'text']);
  });

  it.each<[string, Record<string, unknown>]>([
    ['a DOM event', { on: { onClick: { type: 'reload' } } }],
    ['a node version field', { version: 2 }],
    ['a visibility flag', { visible: false }],
  ])('rejects %s on a node', (_name, extra) => {
    expect(Screen.safeParse(screen({ root: text('root', extra) })).success).toBe(false);
  });
});

describe('"__proto__" keys from JSON', () => {
  // zod records skip such a key without validating its value.
  const root = (json: string) => JSON.parse(`{"root":${json}}`) as Elements;

  it.each([
    ['an element', '{"id":"root","type":"Text","props":{"text":"a"}},"__proto__":{"type":"Video"}'],
    ['props', '{"id":"root","type":"Text","props":{"text":"a","__proto__":{"style":"x"}}}'],
    [
      'action params',
      '{"id":"root","type":"Text","props":{"text":"a"},' +
        '"on":{"press":{"type":"navigate","route":"home","params":{"__proto__":{"a":1}}}}}',
    ],
  ])('are rejected in %s', (_name, json) => {
    expect(Screen.safeParse(screen(root(json))).success).toBe(false);
  });

  it('are rejected by Node alone', () => {
    const node = JSON.parse('{"id":"a","type":"Text","props":{"text":"a","__proto__":{"x":1}}}');
    expect(Node.safeParse(node).success).toBe(false);
    expect(Node.safeParse({ ...node, props: { text: 'a' } }).success).toBe(true);
  });
});

describe('ScreenEnvelope', () => {
  it('lets a client receive types, actions and enum values it does not know', () => {
    const elements = {
      root: { id: 'root', type: 'Carousel', props: { n: 1 }, on: { swipe: { type: 'later' } } },
    };
    const input = { ...screen(elements), presentation: 'drawer' };
    expect(Screen.safeParse(input).success).toBe(false);
    expect(ScreenEnvelope.safeParse(input).success).toBe(true);
  });
});
