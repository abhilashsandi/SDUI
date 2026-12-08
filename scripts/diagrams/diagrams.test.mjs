import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkDrawio } from './check-drawio.mjs';
import { parseFlowchart, parseSequence } from './parse.mjs';
import { VIEWS } from './views.mjs';

const docs = fileURLToPath(new URL('../../docs/architecture', import.meta.url));

const page = (id, cells) =>
  `<diagram id="${id}" name="${id}"><mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>` +
  `<mxCell id="a" vertex="1" parent="1"/>${cells}</root></mxGraphModel></diagram>`;
const file = (cells) => `<mxfile>${page('one', cells)}${page('two', '')}${page('three', '')}</mxfile>`;
const edge = 'edge="1" parent="1" source="a"';

test('the committed draw.io file passes the check', async () => {
  assert.deepEqual(checkDrawio(await readFile(join(docs, 'diagrams.drawio'), 'utf8')), []);
});

test('the check rejects each kind of defect', () => {
  const cases = [
    ['<mxfile><diagram></mxfile>', /not well-formed/],
    [`<mxfile>${page('one', '')}</mxfile>`, /expected 3 pages/],
    [file('<mxCell id="a" vertex="1" parent="1"/>'), /duplicate id/],
    [file(`<mxCell id="e" value="x" ${edge} target="gone"/>`), /has no target/],
    [file(`<mxCell id="e" ${edge} target="a"/>`), /has no label/],
  ];
  for (const [xml, expected] of cases) assert.match(checkDrawio(xml).join('\n'), expected);
});

test('a line the draw.io builder cannot read is an error', () => {
  assert.throws(() => parseFlowchart('flowchart LR\n  a --> b'), /unsupported flowchart line/);
  assert.throws(() => parseFlowchart('flowchart LR\n  a["A"]'), /no "%% at" position/);
  const twice = ['%% at a 0 0', '%% at b 0 0', 'a["A"]', 'b["B"]'].join('\n');
  assert.throws(() => parseFlowchart(twice), /shares its position/);
  assert.throws(() => parseSequence('sequenceDiagram\n  loop x'), /unsupported sequence line/);
});

test('an invalid .mmd file makes the script exit non-zero', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'sdui-broken-'));
  try {
    for (const view of VIEWS) await cp(join(docs, `${view.file}.mmd`), join(dir, `${view.file}.mmd`));
    await writeFile(join(dir, `${VIEWS[0].file}.mmd`), 'flowchart LR\n  a[unclosed -->\n');
    const script = fileURLToPath(new URL('./render.mjs', import.meta.url));
    const result = spawnSync(process.execPath, [script, '--dir', dir], { encoding: 'utf8' });
    assert.equal(result.status, 1, result.stdout);
    assert.match(result.stderr, /Parse error|Syntax error|Lexical error/i);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
