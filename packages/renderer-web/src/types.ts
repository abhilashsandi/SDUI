import type { ComponentProps, ComponentType } from '@sdui/schema';
import type { ReactNode } from 'react';

export interface FieldBinding {
  value: string;
  error: string | undefined;
  change(value: string): void;
}

export interface RenderContext<P> {
  props: P;
  /** Unique per node instance, for labelling elements. */
  uid: string;
  children: ReactNode;
  press: (() => void) | undefined;
  submit: (() => void) | undefined;
  /** Set for TextField only. */
  field: FieldBinding | undefined;
}

/**
 * A plain function, not a component: it must not call hooks. `<Node>`, our json-render component,
 * calls it inside a `try`, so a failing node is contained during server rendering too.
 */
export type RenderNode<P> = (context: RenderContext<P>) => ReactNode;

export type Registry = { [T in ComponentType]?: RenderNode<ComponentProps<T>> };
