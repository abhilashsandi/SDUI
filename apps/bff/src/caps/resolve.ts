import type { CapsManifest } from '@sdui/schema/caps';
import type { Logger } from 'pino';
import { BASELINE, type ManifestRegistry } from './registry.js';

/** The manifest to downgrade to. `schema` is the version the client declares, if any. */
export async function resolveCaps(
  registry: ManifestRegistry,
  hash: string | undefined,
  schema: string | undefined,
  logger: Logger,
): Promise<CapsManifest> {
  const found = hash ? await registry.find(hash) : undefined;
  if (!found) {
    // Truncated: the value is whatever the caller sent.
    logger.warn({ capsHash: hash?.slice(0, 64) }, 'unknown or missing caps, serving the baseline');
  }
  const manifest = found ?? BASELINE;
  const declared = Number(schema);
  return Number.isInteger(declared) && declared > 0 && declared < manifest.schemaVersion
    ? { ...manifest, schemaVersion: declared }
    : manifest;
}
