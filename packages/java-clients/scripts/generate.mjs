/*
 * Generates TypeScript types from the OpenAPI specs.
 * With --check it writes nothing and exits 1 if the committed output is out of date.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import openapiTS, { astToString, COMMENT_HEADER } from 'openapi-typescript';

const services = ['offers', 'profile'];
const check = process.argv.includes('--check');
const outDir = new URL('../src/generated/', import.meta.url);
const normalize = (text) => text.replaceAll('\r\n', '\n');
const stale = [];

await mkdir(outDir, { recursive: true });

for (const service of services) {
  const spec = new URL(`../../../mocks/openapi/${service}-service.yaml`, import.meta.url);
  const output = new URL(`${service}.ts`, outDir);
  const expected = normalize(`${COMMENT_HEADER}${astToString(await openapiTS(spec))}`);

  if (!check) {
    await writeFile(output, expected);
    continue;
  }
  const actual = await readFile(output, 'utf8').catch(() => '');
  if (normalize(actual) !== expected) stale.push(`src/generated/${service}.ts`);
}

if (stale.length > 0) {
  console.error(`Client drift: ${stale.join(', ')} differs from the OpenAPI specs.`);
  console.error('Run `pnpm clients:generate` and commit the result.');
  process.exit(1);
}
console.log(check ? 'Clients match the specs.' : 'Clients generated.');
