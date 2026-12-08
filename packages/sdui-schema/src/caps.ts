/* Node-only entry point (`@sdui/schema/caps`), used at client build time. */
import { createHash } from 'node:crypto';
import { SCHEMA_VERSION } from './version.js';

export interface CapsManifest {
  schemaVersion: number;
  components: string[];
  hash: string;
}

/** The hash depends on the schema version and the set of components, not on their order. */
export function createCapsManifest(
  components: Iterable<string>,
  schemaVersion: number = SCHEMA_VERSION,
): CapsManifest {
  const sorted = [...new Set(components)].sort();
  const hash = createHash('sha256')
    .update(JSON.stringify({ schemaVersion, components: sorted }))
    .digest('hex');
  return { schemaVersion, components: sorted, hash };
}
