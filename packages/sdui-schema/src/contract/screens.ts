import type { ScreenEnvelope } from '../screen.js';

export type Element = ScreenEnvelope['elements'][string];

export const text = (id: string, value: string, extra: Partial<Element> = {}): Element => ({
  id,
  type: 'Text',
  props: { text: value },
  ...extra,
});

/** A screen whose root stacks `children`; `others` are reachable only as children or fallbacks. */
export function screenOf(children: Element[], others: Element[] = []): ScreenEnvelope {
  const root: Element = {
    id: 'root',
    type: 'Stack',
    props: {},
    children: children.map((child) => child.id),
  };
  return {
    schemaVersion: 1,
    screenId: 'contract',
    rev: '1',
    source: 'template',
    presentation: 'screen',
    root: 'root',
    maxAgeSec: 0,
    elements: Object.fromEntries([root, ...children, ...others].map((node) => [node.id, node])),
  };
}
