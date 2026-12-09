import {
  SCHEMA_VERSION,
  type Action,
  type ActionList,
  type ComponentProps,
  type ComponentType,
  type Route,
  type Screen,
  type ScreenElement,
} from '@sdui/schema';

/** An element with its name, while a template builds it. The name becomes its key in `elements`. */
export type Node = ScreenElement & { id: string };

type NodeExtras = Pick<ScreenElement, 'children' | 'on'>;

/** Builds one element with props checked against its component type at compile time. */
export function node<T extends ComponentType>(
  id: string,
  type: T,
  props: ComponentProps<T>,
  extras: NodeExtras = {},
): Node {
  return { id, type, props, ...extras };
}

/** A part of a screen: the names that go under the root, and every element they need. */
export interface Section {
  children: string[];
  nodes: Node[];
}

export const single = (item: Node): Section => ({ children: [item.id], nodes: [item] });

export const navigate = (route: Route, params?: Record<string, string>): Action => ({
  action: 'navigate',
  params: { route, ...(params && { params }) },
});

export function button(
  id: string,
  label: string,
  press: ActionList,
  emphasis: ComponentProps<'Button'>['emphasis'] = 'secondary',
): Node {
  return node(id, 'Button', { label, emphasis }, { on: { press } });
}

/** Wraps sections, in the given order, in the root stack, as a json-render spec. */
export function assembleScreen(
  screenId: string,
  rev: string,
  sections: readonly Section[],
  state?: Record<string, unknown>,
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
    maxAgeSec: 60,
    spec: {
      root: root.id,
      elements: Object.fromEntries(nodes.map(({ id, ...element }) => [id, element])),
      ...(state && { state }),
    },
  };
}
