import type { Node, Screen } from '@sdui/schema';
import type { CapsManifest } from '@sdui/schema/caps';

export type Downgraded = { status: 'ok'; screen: Screen } | { status: 'update_required' };

interface Resolved {
  /** The node that takes this place, if any. */
  id: string | undefined;
  /** A critical node here cannot be shown (INV-7). */
  lost: boolean;
}

/**
 * Rewrites a valid screen to what the manifest can render (INV-6): an unsupported node becomes
 * its fallback or is dropped, and nodes that are no longer referenced are left out. Pure.
 */
export function downgrade(
  screen: Screen,
  manifest: Pick<CapsManifest, 'schemaVersion' | 'components'>,
): Downgraded {
  if (manifest.schemaVersion < screen.schemaVersion) return { status: 'update_required' };
  const supported = new Set(manifest.components);
  const kept = new Map<string, Node>();

  const hasCritical = (id: string): boolean => {
    const node = screen.elements[id];
    return !!node && (!!node.critical || !!node.children?.some(hasCritical));
  };

  function resolve(id: string): Resolved {
    const node = screen.elements[id];
    if (!node) return { id: undefined, lost: false };

    if (!supported.has(node.type)) {
      const substitute = node.fallback === undefined ? undefined : resolve(node.fallback);
      if (substitute?.id !== undefined) return substitute;
      return { id: undefined, lost: hasCritical(id) };
    }

    const children = node.children?.map(resolve);
    // Kept for the renderer's error handling; losing one never blocks the screen.
    const fallback = node.fallback === undefined ? undefined : resolve(node.fallback).id;
    const copy: Node = { ...node };
    delete copy.fallback;
    if (children) copy.children = children.flatMap((child) => child.id ?? []);
    if (fallback !== undefined) copy.fallback = fallback;
    kept.set(id, copy);
    return { id, lost: !!children?.some((child) => child.lost) };
  }

  const root = resolve(screen.root);
  if (root.id === undefined || root.lost) return { status: 'update_required' };
  return {
    status: 'ok',
    screen: { ...screen, root: root.id, elements: Object.fromEntries(kept) },
  };
}
