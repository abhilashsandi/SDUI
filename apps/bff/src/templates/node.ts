import type { ComponentProps, ComponentType, Node } from '@sdui/schema';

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
