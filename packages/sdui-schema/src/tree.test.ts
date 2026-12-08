import { describe, expect, it } from 'vitest';
import { FieldErrorsResponse } from './field-errors.js';
import { Screen } from './screen.js';
import { validateProps } from './validate-props.js';

const text = (id: string) => ({ id, type: 'Text', props: { text: id } });
const stack = (id: string, children: string[]) => ({ id, type: 'Stack', props: {}, children });

const screen = (elements: Record<string, unknown>) => ({
  schemaVersion: 1,
  screenId: 'home',
  rev: '1',
  source: 'template',
  presentation: 'screen',
  root: 'root',
  maxAgeSec: 0,
  elements,
});

describe('tree only (INV-14)', () => {
  it.each([
    [
      'two parents',
      {
        root: stack('root', ['a', 'b']),
        a: stack('a', ['x']),
        b: stack('b', ['x']),
        x: text('x'),
      },
    ],
    ['a repeated child', { root: stack('root', ['x', 'x']), x: text('x') }],
    [
      'a node that is both child and fallback',
      { root: stack('root', ['a', 'x']), a: { ...text('a'), fallback: 'x' }, x: text('x') },
    ],
    ['a reference to the root', { root: stack('root', []), a: stack('a', ['root']) }],
  ])('rejects %s', (_name, elements) => {
    const result = Screen.safeParse(screen(elements));
    expect(result.success).toBe(false);
    expect(JSON.stringify(result.error?.issues)).toContain('more than once');
  });

  it('accepts a tree with a fallback', () => {
    const elements = {
      root: stack('root', ['a']),
      a: { ...text('a'), fallback: 'x' },
      x: text('x'),
    };
    expect(Screen.safeParse(screen(elements)).success).toBe(true);
  });
});

describe('TextField bounds', () => {
  const field = { formId: 'f', name: 'n', label: 'L' };

  it.each([
    [{ maxLength: 1000 }, true],
    [{ maxLength: 1001 }, false],
    [{ pattern: 'a'.repeat(200) }, true],
    [{ pattern: 'a'.repeat(201) }, false],
  ])('%j is valid: %s', (extra, valid) => {
    expect(validateProps('TextField', { ...field, ...extra }).success).toBe(valid);
  });
});

describe('FieldErrorsResponse', () => {
  it('maps field names to messages', () => {
    expect(FieldErrorsResponse.safeParse({ fieldErrors: { name: 'Required' } }).success).toBe(true);
    expect(FieldErrorsResponse.safeParse({ fieldErrors: { name: 1 } }).success).toBe(false);
  });
});
