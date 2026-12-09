interface GraphElement {
  children?: string[] | undefined;
}

export interface GraphIssue {
  path: (string | number)[];
  message: string;
}

function referenceIssues(root: string, elements: Record<string, GraphElement>): GraphIssue[] {
  const issues: GraphIssue[] = [];
  const has = (name: string) => Object.hasOwn(elements, name);
  if (!has(root)) issues.push({ path: ['root'], message: `root "${root}" is not in elements` });
  for (const [key, element] of Object.entries(elements)) {
    element.children?.forEach((child, index) => {
      if (!has(child)) {
        issues.push({ path: ['elements', key, 'children', index], message: `unknown child "${child}"` });
      }
    });
  }
  return issues;
}

/**
 * The graph is a tree: the root has no parent, and every other element is a child at most once.
 * Renderers can then walk it without revisiting elements.
 */
function sharedIssues(root: string, elements: Record<string, GraphElement>): GraphIssue[] {
  const issues: GraphIssue[] = [];
  const seen = new Set<string>([root]);
  for (const [key, element] of Object.entries(elements)) {
    element.children?.forEach((child, index) => {
      if (seen.has(child)) {
        const path = ['elements', key, 'children', index];
        issues.push({ path, message: `"${child}" is referenced more than once` });
      }
      seen.add(child);
    });
  }
  return issues;
}

/** Depth-first search over children, iterative so deep specs cannot overflow. */
function findCycle(elements: Record<string, GraphElement>): string | undefined {
  const edges = (name: string) =>
    (Object.hasOwn(elements, name) ? elements[name]?.children : undefined) ?? [];
  const done = new Set<string>();
  const active = new Set<string>();

  for (const start of Object.keys(elements)) {
    const stack: { name: string; leaving: boolean }[] = [{ name: start, leaving: false }];
    for (let frame = stack.pop(); frame; frame = stack.pop()) {
      const { name, leaving } = frame;
      if (leaving) {
        active.delete(name);
        done.add(name);
        continue;
      }
      if (done.has(name)) continue;
      if (active.has(name)) return name;
      active.add(name);
      stack.push({ name, leaving: true });
      for (const next of edges(name)) stack.push({ name: next, leaving: false });
    }
  }
  return undefined;
}

export function graphIssues(root: string, elements: Record<string, GraphElement>): GraphIssue[] {
  const issues = [...referenceIssues(root, elements), ...sharedIssues(root, elements)];
  const cycle = findCycle(elements);
  if (cycle !== undefined) {
    issues.push({ path: ['elements', cycle], message: `cycle through "${cycle}"` });
  }
  return issues;
}
