import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createCapsManifest, type CapsManifest } from '@sdui/schema/caps';
import type { Logger } from 'pino';
import { z } from 'zod';

/**
 * What a client with an unknown or missing hash gets: the first catalog of schema version 2,
 * json-render's format. Never add to this list, as clients that old cannot learn new components.
 */
export const BASELINE = createCapsManifest(
  [
    'Button',
    'EmptyState',
    'Image',
    'OfferCard',
    'OfferCardV2',
    'SectionHeader',
    'Stack',
    'Text',
    'TextField',
  ],
  2,
);

/** The manifests of published client builds. */
export interface ManifestRegistry {
  find(hash: string): Promise<CapsManifest | undefined>;
}

const Hash = z.string().regex(/^[0-9a-f]{64}$/);
const Manifest = z.object({
  schemaVersion: z.int().positive(),
  components: z.array(z.string().min(1)),
  hash: Hash,
});

/**
 * One file per manifest, named `<hash>.json`. A manifest never changes once published, so a
 * found one is kept in memory; a missing one is looked for again, so publishing needs no restart.
 */
export function createFileManifestRegistry(directory: string, logger: Logger): ManifestRegistry {
  const known = new Map([[BASELINE.hash, BASELINE]]);

  return {
    async find(hash) {
      const cached = known.get(hash);
      if (cached || !Hash.safeParse(hash).success) return cached;
      try {
        const file = await readFile(join(directory, `${hash}.json`), 'utf8');
        const manifest = Manifest.parse(JSON.parse(file));
        const actual = createCapsManifest(manifest.components, manifest.schemaVersion);
        if (actual.hash !== hash) throw new Error('the hash does not match the contents');
        known.set(hash, actual);
        return actual;
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
          logger.error({ err, hash }, 'unusable caps manifest');
        }
        return undefined;
      }
    },
  };
}
