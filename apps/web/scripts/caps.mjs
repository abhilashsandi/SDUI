/*
 * Writes the caps manifest from the renderer's registry, so it cannot drift from the code.
 * With `--publish`, also adds it to the manifests the BFF knows. A published file must stay for
 * as long as clients of that build may be running, so never edit or delete one casually.
 */
import { writeFile } from 'node:fs/promises';
import { registeredTypes } from '@sdui/renderer-web/registry';
import { createCapsManifest } from '@sdui/schema/caps';

const manifest = createCapsManifest(registeredTypes);
const json = `${JSON.stringify(manifest, null, 2)}\n`;
await writeFile(new URL('../caps-manifest.json', import.meta.url), json);
if (process.argv.includes('--publish')) {
  await writeFile(new URL(`../../bff/caps/${manifest.hash}.json`, import.meta.url), json);
}
console.log(`caps manifest: ${manifest.components.length} components, ${manifest.hash}`);
