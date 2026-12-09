import type { EnvelopeElement, ScreenEnvelope } from '../screen.js';
import { SCHEMA_VERSION } from '../version.js';

export type Element = EnvelopeElement;
export type Elements = Record<string, Element>;

export const text = (value: string, extra: Partial<Element> = {}): Element => ({
  type: 'Text',
  props: { text: value },
  ...extra,
});

/**
 * A screen whose root stacks the elements named in `children`, in order. `elements` holds them
 * and anything they refer to.
 */
export function screenOf(
  children: string[],
  elements: Elements,
  state?: Record<string, unknown>,
): ScreenEnvelope {
  return {
    schemaVersion: SCHEMA_VERSION,
    screenId: 'contract',
    rev: '1',
    source: 'template',
    presentation: 'screen',
    maxAgeSec: 0,
    spec: {
      root: 'root',
      elements: { root: { type: 'Stack', props: {}, children }, ...elements },
      ...(state && { state }),
    },
  };
}
