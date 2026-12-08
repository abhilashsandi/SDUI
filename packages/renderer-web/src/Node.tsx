import type { PlannedNode } from '@sdui/renderer-core';
import { useEffect, useId, useSyncExternalStore, type ReactNode } from 'react';
import { useRenderer } from './context.js';
import { ErrorBoundary } from './ErrorBoundary.js';
import type { FieldBinding, RenderNode } from './types.js';

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Renders one planned node and, through it, its children. */
export function Node({ id }: { id: string }) {
  const { plan, telemetry } = useRenderer();
  const node = plan.nodes.get(id);
  if (!node) return null;
  const replacement = node.errorFallback ? <Node id={node.errorFallback} /> : null;

  return (
    <ErrorBoundary
      resetKey={node}
      replacement={replacement}
      onError={(error) =>
        telemetry({
          type: 'node_error',
          nodeId: id,
          nodeType: node.type,
          message: messageOf(error),
        })
      }
    >
      <NodeContent node={node} replacement={replacement} />
    </ErrorBoundary>
  );
}

function NodeContent({ node, replacement }: { node: PlannedNode; replacement: ReactNode }) {
  const { registry, dispatch } = useRenderer();
  const uid = useId();
  const field = useField(node);
  const { press, submit } = node.events;
  const render = Object.hasOwn(registry, node.type)
    ? (registry[node.type as keyof typeof registry] as RenderNode<Record<string, unknown>>)
    : undefined;

  try {
    return (
      render?.({
        props: node.props,
        uid,
        field,
        press: press && (() => void dispatch(press)),
        submit: submit && (() => void dispatch(submit)),
        children: node.children.map((child) => <Node key={child} id={child} />),
      }) ?? null
    );
  } catch (error) {
    return (
      <>
        <ReportError node={node} message={messageOf(error)} />
        {replacement}
      </>
    );
  }
}

function ReportError({ node, message }: { node: PlannedNode; message: string }) {
  const { telemetry } = useRenderer();
  const { id, type } = node;
  useEffect(() => {
    telemetry({ type: 'node_error', nodeId: id, nodeType: type, message });
  }, [telemetry, id, type, message]);
  return null;
}

/** Hooks must run for every node, so non-fields subscribe to a constant. */
function useField(node: PlannedNode): FieldBinding | undefined {
  const { forms } = useRenderer();
  const isField = node.type === 'TextField';
  const { formId = '', name = '' } = node.props as { formId?: string; name?: string };
  const read = () => (isField ? forms.getValue(formId, name) : '');
  const readError = () => (isField ? forms.getError(formId, name) : undefined);
  const value = useSyncExternalStore(forms.subscribe, read, read);
  const error = useSyncExternalStore(forms.subscribe, readError, readError);
  if (!isField) return undefined;
  return { value, error, change: (next) => forms.setValue(formId, name, next) };
}
