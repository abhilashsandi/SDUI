import { describe, expect, it } from 'vitest';
import { ScreenElement } from './element.js';
import { Screen, ScreenEnvelope } from './screen.js';
import { SCHEMA_VERSION } from './version.js';

type Elements = Record<string, Record<string, unknown>>;

const text = (name: string, extra: Record<string, unknown> = {}) => ({
  type: 'Text',
  props: { text: name },
  ...extra,
});
const stack = (children: string[]) => ({ type: 'Stack', props: {}, children });

const screen = (elements: Elements, root = 'root', state?: object) => ({
  schemaVersion: SCHEMA_VERSION,
  screenId: 'test',
  rev: '1',
  source: 'template',
  presentation: 'screen',
  maxAgeSec: 0,
  spec: { root, elements, ...(state && { state }) },
});

describe('Screen', () => {
  it('accepts a json-render spec with actions and state', () => {
    const elements = {
      root: stack(['a', 'b']),
      a: text('a', { on: { press: [{ action: 'reload' }, { action: 'dismiss' }] } }),
      b: {
        type: 'TextField',
        props: { formId: 'f', name: 'n', label: 'N', value: { $bindState: '/f/n' } },
      },
    };
    expect(Screen.safeParse(screen(elements, 'root', { f: { n: 'Asha' } })).success).toBe(true);
  });

  it.each<[string, Elements]>([
    ['a missing root', { a: text('a') }],
    ['a dangling child', { root: stack(['gone']) }],
    ['a prototype key as child', { root: stack(['toString']) }],
    ['a self cycle', { root: stack(['root']) }],
    ['a child cycle', { root: stack(['a']), a: stack(['root']) }],
    ['a cycle away from the root', { root: text('root'), a: stack(['a']) }],
    ['one element with two parents', { root: stack(['a', 'b']), a: stack(['c']), b: stack(['c']), c: text('c') }],
    ['a repeated child', { root: stack(['x', 'x']), x: text('x') }],
  ])('rejects %s (INV-14)', (_name, elements) => {
    expect(Screen.safeParse(screen(elements)).success).toBe(false);
  });

  it('reports bad props with their path', () => {
    const result = Screen.safeParse(screen({ root: { ...text('root'), props: { text: 1 } } }));
    expect(result.error?.issues[0]?.path).toEqual(['spec', 'elements', 'root', 'props', 'text']);
  });

  it.each<[string, Record<string, unknown>]>([
    ['an id field', { id: 'root' }],
    ['a fallback', { fallback: 'x' }],
    ['a DOM event', { on: { onClick: { action: 'reload' } } }],
    ['the old action shape', { on: { press: { type: 'reload' } } }],
    ['json-render visibility', { visible: false }],
    ['json-render repeat', { repeat: { statePath: '/items' } }],
    ['json-render watch', { watch: { '/a': { action: 'reload' } } }],
  ])('rejects %s on an element', (_name, extra) => {
    expect(Screen.safeParse(screen({ root: text('root', extra) })).success).toBe(false);
  });

  it('rejects metadata inside the spec and spec fields outside it', () => {
    const good = screen({ root: text('root') });
    expect(Screen.safeParse({ ...good, spec: { ...good.spec, rev: '1' } }).success).toBe(false);
    expect(Screen.safeParse({ ...good, root: 'root' }).success).toBe(false);
  });
});

describe('"__proto__" keys from JSON', () => {
  // zod records skip such a key without validating its value.
  const root = (json: string) => JSON.parse(`{"root":${json}}`) as Elements;

  it.each([
    ['an element', '{"type":"Text","props":{"text":"a"}},"__proto__":{"type":"Video"}'],
    ['props', '{"type":"Text","props":{"text":"a","__proto__":{"style":"x"}}}'],
    [
      'action params',
      '{"type":"Text","props":{"text":"a"},' +
        '"on":{"press":{"action":"navigate","params":{"route":"home","params":{"__proto__":{"a":1}}}}}}',
    ],
  ])('are rejected in %s', (_name, json) => {
    expect(Screen.safeParse(screen(root(json))).success).toBe(false);
  });

  it('are rejected in state', () => {
    const state = JSON.parse('{"__proto__":{"admin":true}}');
    expect(Screen.safeParse(screen({ root: text('root') }, 'root', state)).success).toBe(false);
  });

  it('are rejected by ScreenElement alone', () => {
    const element = JSON.parse('{"type":"Text","props":{"text":"a","__proto__":{"x":1}}}');
    expect(ScreenElement.safeParse(element).success).toBe(false);
    expect(ScreenElement.safeParse({ ...element, props: { text: 'a' } }).success).toBe(true);
  });
});

describe('ScreenEnvelope', () => {
  it('lets a client receive types, actions and enum values it does not know', () => {
    const elements = { root: { type: 'Carousel', props: { n: 1 }, on: { swipe: { action: 'later' } } } };
    const input = { ...screen(elements), presentation: 'drawer' };
    expect(Screen.safeParse(input).success).toBe(false);
    expect(ScreenEnvelope.safeParse(input).success).toBe(true);
  });
});
