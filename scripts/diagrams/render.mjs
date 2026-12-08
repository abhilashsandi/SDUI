/*
 * `npm run diagrams`: renders every view in docs/architecture to SVG and PNG, rebuilds the draw.io
 * file and checks it. Exits 1 on the first error. `--dir <path>` works on another folder (tests).
 */
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, promisify } from 'node:util';
import { findBrowser } from './browser.mjs';
import { checkDrawio } from './check-drawio.mjs';
import { buildDrawio } from './drawio.mjs';
import { VIEWS } from './views.mjs';

const run = promisify(execFile);
const root = fileURLToPath(new URL('../..', import.meta.url));
const cli = join(root, 'node_modules', '@mermaid-js', 'mermaid-cli', 'src', 'cli.js');
const { values } = parseArgs({ options: { dir: { type: 'string' } } });
const dir = resolve(values.dir ?? join(root, 'docs', 'architecture'));
const temp = await mkdtemp(join(tmpdir(), 'sdui-diagrams-'));

try {
  const puppeteer = join(temp, 'puppeteer.json');
  await writeFile(puppeteer, JSON.stringify({ executablePath: findBrowser() }));
  const config = fileURLToPath(new URL('./mermaid.json', import.meta.url));
  for (const { file } of VIEWS) {
    for (const format of ['svg', 'png']) {
      const output = join(dir, `${file}.${format}`);
      const input = join(dir, `${file}.mmd`);
      const options = ['-i', input, '-o', output, '-p', puppeteer, '-c', config];
      await run(process.execPath, [cli, ...options, '-b', 'white', '-s', '2', '-q']);
      console.log(`rendered ${file}.${format}`);
    }
  }
  const views = await Promise.all(
    VIEWS.map(async (view) => ({
      ...view,
      // A checkout with CRLF line ends must give the same file.
      source: (await readFile(join(dir, `${view.file}.mmd`), 'utf8')).replaceAll('\r\n', '\n'),
    })),
  );
  const xml = buildDrawio(views);
  const problems = checkDrawio(xml, VIEWS.length);
  if (problems.length > 0) throw new Error(`draw.io check failed:\n${problems.join('\n')}`);
  await writeFile(join(dir, 'diagrams.drawio'), xml);
  console.log(`diagrams.drawio: ${VIEWS.length} pages, check passed`);
} catch (error) {
  console.error(error.stderr || error.message);
  process.exitCode = 1;
} finally {
  await rm(temp, { recursive: true, force: true });
}
