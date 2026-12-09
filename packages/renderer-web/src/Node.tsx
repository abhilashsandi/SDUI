import { useBoundProp, useStateStore, useStateValue, type ComponentRenderProps } from '@json-render/react';
import { formErrorsPath } from '@sdui/renderer-core';
import { useEffect, useId } from 'react';
import { useRenderer } from './context.js';
import { ErrorBoundary } from './ErrorBoundary.js';
import type { FieldBinding, RenderNode } from './types.js';

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** The element's name, which `<Renderer>` adds to each element it hands to json-render. */
export const NAME_KEY = 'sduiName';

interface NodeInfo {
  id: string;
  type: string;
}

/**
 * The component json-render uses for every type. It calls our render function for the type,
 * and adds telemetry and containment: a failing node disappears, during server rendering too.
 */
export function Node(rendered: ComponentRenderProps) {
  const { telemetry } = useRenderer();
  const node: NodeInfo = {
    id: String((rendered.element as unknown as Record<string, unknown>)[NAME_KEY] ?? ''),
    type: rendered.element.type,
  };
  return (
    <ErrorBoundary
      resetKey={rendered.element}
      onError={(error) =>
        telemetry({ type: 'node_error', nodeId: node.id, nodeType: node.type, message: messageOf(error) })
      }
    >
      <NodeContent node={node} rendered={rendered} />
    </ErrorBoundary>
  );
}

function NodeContent({ node, rendered }: { node: NodeInfo; rendered: ComponentRenderProps }) {
  const { registry } = useRenderer();
  const uid = useId();
  const field = useField(rendered);
  const render = Object.hasOwn(registry, node.type)
    ? (registry[node.type as keyof typeof registry] as RenderNode<Record<string, unknown>>)
    : undefined;
  const handlerFor = (event: 'press' | 'submit') => {
    const { bound, emit } = rendered.on(event);
    return bound ? () => emit() : undefined;
  };

  try {
    return (
      render?.({
        props: rendered.element.props,
        uid,
        field,
        press: handlerFor('press'),
        submit: handlerFor('submit'),
        children: rendered.children,
      }) ?? null
    );
  } catch (error) {
    return <ReportError node={node} message={messageOf(error)} />;
  }
}

function ReportError({ node, message }: { node: NodeInfo; message: string }) {
  const { telemetry } = useRenderer();
  const { id, type } = node;
  useEffect(() => {
    telemetry({ type: 'node_error', nodeId: id, nodeType: type, message });
  }, [telemetry, id, type, message]);
  return null;
}

/**
 * A text field's value comes from state through `$bindState`, and its error from
 * `/formErrors/<formId>/<name>`. Hooks run for every node, so other types read nothing useful.
 */
function useField({ element, bindings }: ComponentRenderProps): FieldBinding | undefined {
  const isField = element.type === 'TextField';
  const { formId = '', name = '', value: raw } = element.props as {
    formId?: string;
    name?: string;
    value?: unknown;
  };
  const errorPath = formErrorsPath(formId, name);
  const store = useStateStore();
  const [value, setValue] = useBoundProp<string>(
    typeof raw === 'string' ? raw : undefined,
    isField ? bindings?.value : undefined,
  );
  // Other types watch a path that never changes, so typing does not redraw them.
  const error = useStateValue<string>(isField ? errorPath : '/sduiNothing');
  if (!isField) return undefined;
  return {
    value: value ?? '',
    error: typeof error === 'string' ? error : undefined,
    change: (next) => {
      setValue(next);
      if (error !== undefined) store.set(errorPath, undefined);
    },
  };
}
