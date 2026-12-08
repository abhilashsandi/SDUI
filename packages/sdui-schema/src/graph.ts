interface GraphNode {
  id: string;
  children?: string[] | undefined;
  fallback?: string | undefined;
}

export interface GraphIssue {
  path: (string | number)[];
  message: string;
}

function referenceIssues(root: string, elements: Record<string, GraphNode>): GraphIssue[] {
  const issues: GraphIssue[] = [];
  const has = (id: string) => Object.hasOwn(elements, id);
  if (!has(root)) issues.push({ path: ['root'], message: `root "${root}" is not in elements` });

  for (const [key, node] of Object.entries(elements)) {
    const path = ['elements', key];
    if (node.id !== key) {
      issues.push({ path: [...path, 'id'], message: `id "${node.id}" differs from key "${key}"` });
    }
    node.children?.forEach((child, index) => {
      if (!has(child)) {
        issues.push({ path: [...path, 'children', index], message: `unknown child "${child}"` });
      }
    });
    if (node.fallback !== undefined && !has(node.fallback)) {
      issues.push({ path: [...path, 'fallback'], message: `unknown fallback "${node.fallback}"` });
    }
  }
  return issues;
}

/**
 * The graph is a tree: the root has no parent, and every other node is referenced at most once,
 * whether as a child or as a fallback. Renderers can then walk it without revisiting nodes.
 */
function sharedNodeIssues(root: string, elements: Record<string, GraphNode>): GraphIssue[] {
  const issues: GraphIssue[] = [];
  const seen = new Set<string>([root]);
  const claim = (id: string, path: (string | number)[]) => {
    if (seen.has(id)) issues.push({ path, message: `"${id}" is referenced more than once` });
    seen.add(id);
  };
  for (const [key, node] of Object.entries(elements)) {
    node.children?.forEach((child, index) => claim(child, ['elements', key, 'children', index]));
    if (node.fallback !== undefined) claim(node.fallback, ['elements', key, 'fallback']);
  }
  return issues;
}

/** Depth-first search over children and fallbacks, iterative so deep specs cannot overflow. */
function findCycle(elements: Record<string, GraphNode>): string | undefined {
  const edges = (id: string): string[] => {
    const node = Object.hasOwn(elements, id) ? elements[id] : undefined;
    if (!node) return [];
    return [...(node.children ?? []), ...(node.fallback === undefined ? [] : [node.fallback])];
  };
  const done = new Set<string>();
  const active = new Set<string>();

  for (const start of Object.keys(elements)) {
    const stack: { id: string; leaving: boolean }[] = [{ id: start, leaving: false }];
    for (let frame = stack.pop(); frame; frame = stack.pop()) {
      const { id, leaving } = frame;
      if (leaving) {
        active.delete(id);
        done.add(id);
        continue;
      }
      if (done.has(id)) continue;
      if (active.has(id)) return id;
      active.add(id);
      stack.push({ id, leaving: true });
      for (const next of edges(id)) stack.push({ id: next, leaving: false });
    }
  }
  return undefined;
}

export function graphIssues(root: string, elements: Record<string, GraphNode>): GraphIssue[] {
  const issues = [...referenceIssues(root, elements), ...sharedNodeIssues(root, elements)];
  const cycle = findCycle(elements);
  if (cycle !== undefined) {
    issues.push({ path: ['elements', cycle], message: `cycle through "${cycle}"` });
  }
  return issues;
}
