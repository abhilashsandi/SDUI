import { ActionList, type ActionList as Actions, type EnvelopeSpec } from '@sdui/schema';
import { readProps } from './props.js';
import type { TelemetryEvent } from './telemetry.js';

export const MAX_DEPTH = 64;
const EVENTS = ['press', 'submit'] as const;

/** One element of a json-render spec, as this client will draw it. */
export interface SafeElement {
  type: string;
  props: Record<string, unknown>;
  children: string[];
  on?: Partial<Record<(typeof EVENTS)[number], Actions>>;
}

export interface SafeSpec {
  /** Undefined when nothing on the screen can be drawn. */
  root: string | undefined;
  elements: Record<string, SafeElement>;
  state: Record<string, unknown>;
  issues: TelemetryEvent[];
}

/**
 * Makes a screen's spec safe to hand to json-render, which trusts its input. Walks the tree once
 * from the root and keeps an element only if this client supports its type and its props are
 * valid. Each element is used once and nesting stops at MAX_DEPTH, so a loop cannot hang the
 * renderer. Invalid actions are removed. Elements nothing refers to are left out.
 */
export function sanitizeSpec(spec: EnvelopeSpec, supports: (type: string) => boolean): SafeSpec {
  const elements = new Map<string, SafeElement>();
  const issues: TelemetryEvent[] = [];
  const visited = new Set<string>();

  function visit(id: string, depth: number): string | undefined {
    const element = Object.hasOwn(spec.elements, id) ? spec.elements[id] : undefined;
    if (!element || visited.has(id) || depth > MAX_DEPTH) {
      const message = !element ? 'missing' : visited.has(id) ? 'referenced twice' : 'too deep';
      issues.push({ type: 'node_dropped', nodeId: id, message });
      return undefined;
    }
    visited.add(id);
    const about = { nodeId: id, nodeType: element.type };
    if (!supports(element.type)) {
      issues.push({ type: 'node_unsupported', ...about });
      return undefined;
    }
    const props = readProps(element.type, element.props);
    if (!props.ok) {
      issues.push({ type: 'node_invalid', ...about, message: props.message });
      return undefined;
    }
    if (props.ignored.length > 0) {
      issues.push({ type: 'props_ignored', ...about, message: props.ignored.join(', ') });
    }
    const on: SafeElement['on'] = {};
    for (const event of EVENTS) {
      const raw = element.on?.[event];
      if (raw === undefined) continue;
      const actions = ActionList.safeParse(raw);
      if (actions.success) on[event] = actions.data;
      else issues.push({ type: 'action_invalid', ...about, message: event });
    }
    const children = (element.children ?? [])
      .map((child) => visit(child, depth + 1))
      .filter((child) => child !== undefined);
    elements.set(id, {
      type: element.type,
      props: props.props,
      children,
      ...(Object.keys(on).length > 0 && { on }),
    });
    return id;
  }

  const root = visit(spec.root, 0);
  // fromEntries makes own properties, so a name such as "__proto__" stays an ordinary key.
  return { root, elements: Object.fromEntries(elements), state: spec.state ?? {}, issues };
}
