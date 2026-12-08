/* Writes the caps manifest from the renderer's registry, so it cannot drift from the code. */
import { writeFile } from 'node:fs/promises';
import { registeredTypes } from '@sdui/renderer-web/registry';
import { createCapsManifest } from '@sdui/schema/caps';

const manifest = createCapsManifest(registeredTypes);
await writeFile(
  new URL('../caps-manifest.json', import.meta.url),
  `${JSON.stringify(manifest, null, 2)}\n`,
);
console.log(`caps manifest: ${manifest.components.length} components, ${manifest.hash}`);
