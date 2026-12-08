import { Action, isComponentType, type ScreenEnvelope } from '@sdui/schema';
import type { FieldDefaults } from './forms.js';
import { readProps } from './props.js';
import type { TelemetryEvent } from './telemetry.js';

export const MAX_DEPTH = 64;

export interface PlannedNode {
  id: string;
  type: string;
  props: Record<string, unknown>;
  events: { press?: Action; submit?: Action };
  /** Ids of planned nodes, in order. */
  children: string[];
  /** Planned node to show if this node's component throws. */
  errorFallback?: string;
}

export interface ScreenPlan {
  /** Undefined when nothing on the screen can be rendered. */
  root: string | undefined;
  nodes: ReadonlyMap<string, PlannedNode>;
  /** Every form field in the rendered tree, with its server value. */
  fields: FieldDefaults[];
  issues: TelemetryEvent[];
}

type Element = ScreenEnvelope['elements'][string];

/**
 * Walks the tree once and decides what each node becomes: itself, its fallback or nothing.
 * Each element is used at most once, so even an unsound envelope cannot loop or fan out.
 */
export function planScreen(
  screen: ScreenEnvelope,
  supports: (type: string) => boolean,
): ScreenPlan {
  const nodes = new Map<string, PlannedNode>();
  const issues: TelemetryEvent[] = [];
  const visited = new Set<string>();

  function visit(id: string, depth: number): string | undefined {
    const element = Object.hasOwn(screen.elements, id) ? screen.elements[id] : undefined;
    if (!element || visited.has(id) || depth > MAX_DEPTH) {
      const message = !element ? 'missing' : visited.has(id) ? 'referenced twice' : 'too deep';
      issues.push({ type: 'node_dropped', nodeId: id, message });
      return undefined;
    }
    visited.add(id);
    const about = { nodeId: id, nodeType: element.type };
    const fallback = () =>
      element.fallback === undefined ? undefined : visit(element.fallback, depth + 1);

    if (!isComponentType(element.type) || !supports(element.type)) {
      issues.push({ type: 'node_unsupported', ...about });
      return fallback();
    }
    const props = readProps(element.type, element.props);
    if (!props.ok) {
      issues.push({ type: 'node_invalid', ...about, message: props.message });
      return fallback();
    }
    if (props.ignored.length > 0) {
      issues.push({ type: 'props_ignored', ...about, message: props.ignored.join(', ') });
    }

    const children = (element.children ?? [])
      .map((child) => visit(child, depth + 1))
      .filter((child) => child !== undefined);
    const errorFallback = fallback();
    nodes.set(id, {
      id,
      type: element.type,
      props: props.props,
      events: readEvents(element, about, issues),
      children,
      ...(errorFallback !== undefined && { errorFallback }),
    });
    return id;
  }

  const root = visit(screen.root, 0);
  return { root, nodes, fields: collectFields(root, nodes), issues };
}

function readEvents(
  element: Element,
  about: { nodeId: string; nodeType: string },
  issues: TelemetryEvent[],
): PlannedNode['events'] {
  const events: PlannedNode['events'] = {};
  for (const name of ['press', 'submit'] as const) {
    const raw = element.on?.[name];
    if (raw === undefined) continue;
    const action = Action.safeParse(raw);
    if (action.success) events[name] = action.data;
    else issues.push({ type: 'action_invalid', ...about, message: name });
  }
  return events;
}

/** Fields in fallbacks that are not on screen must not be submitted, so follow children only. */
function collectFields(
  root: string | undefined,
  nodes: ReadonlyMap<string, PlannedNode>,
): FieldDefaults[] {
  const fields: FieldDefaults[] = [];
  const stack = root === undefined ? [] : [root];
  for (let id = stack.pop(); id !== undefined; id = stack.pop()) {
    const node = nodes.get(id);
    if (!node) continue;
    if (node.type === 'TextField') {
      const { formId, name, value } = node.props as {
        formId: string;
        name: string;
        value?: string;
      };
      fields.push({ formId, name, value: value ?? '' });
    }
    stack.push(...[...node.children].reverse());
  }
  return fields;
}
