import type { EnvelopeSpec } from '@sdui/schema';
import { describe, expect, it } from 'vitest';
import { sanitizeSpec } from './sanitize.js';
import { stateChanges } from './state.js';

const text = (value: string, extra: object = {}) => ({ type: 'Text', props: { text: value }, ...extra });
const stack = (children: string[]) => ({ type: 'Stack', props: {}, children });
const all = () => true;
const types = (spec: ReturnType<typeof sanitizeSpec>) => spec.issues.map((issue) => `${issue.type}:${issue.nodeId}`);

describe('sanitizeSpec', () => {
  it('keeps a valid tree, with its actions and state', () => {
    const press = { action: 'reload' };
    const spec: EnvelopeSpec = { root: 'root', elements: { root: stack(['a']), a: text('a', { on: { press } }) }, state: { x: 1 } };
    const safe = sanitizeSpec(spec, all);
    expect(safe.root).toBe('root');
    expect(safe.elements.a).toEqual({ type: 'Text', props: { text: 'a' }, children: [], on: { press } });
    expect(safe.state).toEqual({ x: 1 });
    expect(safe.issues).toEqual([]);
  });

  it('drops unsupported and invalid elements with their children, and says why', () => {
    const spec: EnvelopeSpec = {
      root: 'root',
      elements: {
        root: stack(['new', 'bad', 'ok']),
        new: { type: 'Carousel', props: {}, children: ['inner'] },
        inner: text('inner'),
        bad: { type: 'Text', props: { text: 1 } },
        ok: text('ok'),
      },
    };
    const safe = sanitizeSpec(spec, (type) => type !== 'Carousel');
    expect(safe.elements.root?.children).toEqual(['ok']);
    expect(Object.keys(safe.elements)).toEqual(['ok', 'root']);
    expect(types(safe)).toEqual(['node_unsupported:new', 'node_invalid:bad']);
  });

  it('stops loops and repeated children', () => {
    const spec: EnvelopeSpec = { root: 'root', elements: { root: stack(['a', 'a']), a: stack(['root']) } };
    const safe = sanitizeSpec(spec, all);
    expect(safe.elements.root?.children).toEqual(['a']);
    expect(safe.elements.a?.children).toEqual([]);
    expect(types(safe)).toEqual(['node_dropped:root', 'node_dropped:a']);
  });

  it('removes invalid actions and json-render built-ins', () => {
    const on = { press: { action: 'setState', params: { statePath: '/a', value: 1 } } };
    const safe = sanitizeSpec({ root: 'root', elements: { root: text('a', { on }) } }, all);
    expect(safe.elements.root?.on).toBeUndefined();
    expect(types(safe)).toEqual(['action_invalid:root']);
  });

  it('keeps names that are special in JavaScript as plain keys', () => {
    const elements = JSON.parse('{"root":{"type":"Stack","props":{},"children":["__proto__","constructor"]},"__proto__":{"type":"Text","props":{"text":"p"}}}');
    const safe = sanitizeSpec({ root: 'root', elements }, all);
    expect(Object.hasOwn(safe.elements, '__proto__')).toBe(true);
    expect(safe.elements.root?.children).toEqual(['__proto__']);
    expect(types(safe)).toEqual(['node_dropped:constructor']);
  });

  it('ignores props a newer server added', () => {
    const safe = sanitizeSpec({ root: 'root', elements: { root: { type: 'Text', props: { text: 'a', sparkle: true } } } }, all);
    expect(safe.elements.root?.props).toEqual({ text: 'a' });
    expect(types(safe)).toEqual(['props_ignored:root']);
  });
});

describe('stateChanges', () => {
  it('lists only what the server changed', () => {
    expect(stateChanges({ f: { a: '1', b: '2' } }, { f: { a: '1', b: '3', c: '4' } })).toEqual({ '/f/b': '3', '/f/c': '4' });
    expect(stateChanges({ f: { a: '1' } }, {})).toEqual({ '/f/a': undefined });
  });
});
