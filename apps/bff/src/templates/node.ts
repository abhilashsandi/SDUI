import {
  SCHEMA_VERSION,
  type Action,
  type ComponentProps,
  type ComponentType,
  type Node,
  type Screen,
} from '@sdui/schema';

type NodeExtras = Pick<Node, 'children' | 'on' | 'fallback' | 'critical'>;

/** Builds one node with props checked against its component type at compile time. */
export function node<T extends ComponentType>(
  id: string,
  type: T,
  props: ComponentProps<T>,
  extras: NodeExtras = {},
): Node {
  return { id, type, props, ...extras };
}

/** A part of a screen: the ids that go under the root, and every node they need. */
export interface Section {
  children: string[];
  nodes: Node[];
}

export const single = (item: Node): Section => ({ children: [item.id], nodes: [item] });

export function button(
  id: string,
  label: string,
  press: Action,
  emphasis: ComponentProps<'Button'>['emphasis'] = 'secondary',
): Node {
  return node(id, 'Button', { label, emphasis }, { on: { press } });
}

/** Wraps sections, in the given order, in the root stack. */
export function assembleScreen(
  screenId: string,
  rev: string,
  sections: readonly Section[],
): Screen {
  const root = node(
    'root',
    'Stack',
    { direction: 'vertical', gap: 'md', padding: 'lg' },
    { children: sections.flatMap((section) => section.children) },
  );
  const nodes = [root, ...sections.flatMap((section) => section.nodes)];
  return {
    schemaVersion: SCHEMA_VERSION,
    screenId,
    rev,
    source: 'template',
    presentation: 'screen',
    root: root.id,
    elements: Object.fromEntries(nodes.map((item) => [item.id, item])),
    maxAgeSec: 60,
  };
}
