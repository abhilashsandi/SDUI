import type { Screen, ScreenElement } from '@sdui/schema';
import type { CapsManifest } from '@sdui/schema/caps';

export type Downgraded = { status: 'ok'; screen: Screen } | { status: 'update_required' };

/**
 * Rewrites a valid screen to what the manifest can render (INV-6): an element of a type the
 * client does not have is left out, with everything inside it. A client with an older schema
 * version, or one that cannot show the root, must update. Pure.
 */
export function downgrade(
  screen: Screen,
  manifest: Pick<CapsManifest, 'schemaVersion' | 'components'>,
): Downgraded {
  if (manifest.schemaVersion < screen.schemaVersion) return { status: 'update_required' };
  const { root, elements } = screen.spec;
  const supported = new Set(manifest.components);
  const kept = new Map<string, ScreenElement>();

  function keep(name: string): boolean {
    const element = elements[name];
    if (!element || !supported.has(element.type)) return false;
    const children = element.children?.filter(keep);
    kept.set(name, { ...element, ...(children && { children }) });
    return true;
  }

  if (!keep(root)) return { status: 'update_required' };
  return {
    status: 'ok',
    screen: { ...screen, spec: { ...screen.spec, elements: Object.fromEntries(kept) } },
  };
}
