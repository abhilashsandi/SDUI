import type { ScreenEnvelope } from '@sdui/schema';
import { describe, expect, it } from 'vitest';
import { MAX_DEPTH, planScreen } from './plan.js';

type Elements = ScreenEnvelope['elements'];

const envelope = (elements: Elements, root = 'root'): ScreenEnvelope => ({
  schemaVersion: 1,
  screenId: 'test',
  rev: '1',
  source: 'template',
  presentation: 'screen',
  root,
  maxAgeSec: 0,
  elements,
});
const text = (id: string, extra: object = {}) => ({
  id,
  type: 'Text',
  props: { text: id },
  ...extra,
});
const stack = (id: string, children: string[]) => ({ id, type: 'Stack', props: {}, children });
const all = () => true;

describe('planScreen', () => {
  it('uses the fallback of an unknown type, else skips it, and keeps the siblings', () => {
    const plan = planScreen(
      envelope({
        root: stack('root', ['new', 'gone', 'last']),
        new: { id: 'new', type: 'Carousel', props: {}, fallback: 'old' },
        old: text('old'),
        gone: { id: 'gone', type: 'Carousel', props: {} },
        last: text('last'),
      }),
      all,
    );
    expect(plan.nodes.get('root')?.children).toEqual(['old', 'last']);
    expect(plan.issues.map((issue) => [issue.type, issue.nodeId])).toEqual([
      ['node_unsupported', 'new'],
      ['node_unsupported', 'gone'],
    ]);
  });

  it('treats a type the client cannot render like an unknown one', () => {
    const plan = planScreen(envelope({ root: text('root') }), (type) => type !== 'Text');
    expect(plan.root).toBeUndefined();
  });

  it('falls back on invalid props and ignores unknown ones', () => {
    const plan = planScreen(
      envelope({
        root: stack('root', ['bad', 'newer']),
        bad: { id: 'bad', type: 'Text', props: { text: '' } },
        newer: { id: 'newer', type: 'Text', props: { text: 'Hi', weight: 'bold' } },
      }),
      all,
    );
    expect(plan.nodes.get('root')?.children).toEqual(['newer']);
    expect(plan.nodes.get('newer')?.props).toEqual({ text: 'Hi' });
    expect(plan.issues.map((issue) => issue.type)).toEqual(['node_invalid', 'props_ignored']);
  });

  it('drops invalid actions but keeps the node', () => {
    const plan = planScreen(
      envelope({ root: text('root', { on: { press: { type: 'explode' } } }) }),
      all,
    );
    expect(plan.nodes.get('root')?.events).toEqual({});
    expect(plan.issues.map((issue) => issue.type)).toEqual(['action_invalid']);
  });

  it('survives cycles, shared nodes and missing ids', () => {
    const plan = planScreen(
      envelope({
        root: stack('root', ['a', 'a', 'nope', 'toString']),
        a: stack('a', ['root']),
      }),
      all,
    );
    expect(plan.nodes.get('root')?.children).toEqual(['a']);
    expect(plan.nodes.get('a')?.children).toEqual([]);
    expect(plan.issues.every((issue) => issue.type === 'node_dropped')).toBe(true);
  });

  it('stops at the depth limit', () => {
    const elements: Elements = {};
    for (let i = 0; i < 500; i += 1) elements[`n${i}`] = stack(`n${i}`, [`n${i + 1}`]);
    const plan = planScreen(envelope(elements, 'n0'), all);
    expect(plan.nodes.size).toBe(MAX_DEPTH + 1);
  });

  it('collects the fields on screen, not those in unused fallbacks', () => {
    const field = (id: string, name: string, extra: object = {}) => ({
      id,
      type: 'TextField',
      props: { formId: 'f', name, label: name, value: `${name}-value` },
      ...extra,
    });
    const plan = planScreen(
      envelope({
        root: stack('root', ['one', 'two']),
        one: field('one', 'first', { fallback: 'spare' }),
        two: field('two', 'second'),
        spare: field('spare', 'spare'),
      }),
      all,
    );
    expect(plan.fields.map((item) => item.name)).toEqual(['first', 'second']);
    expect(plan.nodes.get('one')?.errorFallback).toBe('spare');
  });
});
