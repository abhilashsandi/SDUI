/* Structural check of a draw.io file. It does not replace opening the file in draw.io. */
import { XMLParser, XMLValidator } from 'fast-xml-parser';

const list = (item) => (item === undefined ? [] : [item].flat());

/** Returns the problems found; an empty list means the file is sound. */
export function checkDrawio(xml, pageCount = 3) {
  const valid = XMLValidator.validate(xml);
  if (valid !== true) return [`not well-formed XML: ${valid.err.msg} (line ${valid.err.line})`];
  const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '' });
  const pages = list(parser.parse(xml).mxfile?.diagram);
  const problems = [];
  if (pages.length !== pageCount) problems.push(`expected ${pageCount} pages, got ${pages.length}`);
  const pageIds = new Set(pages.map((page) => page.id));
  if (pageIds.size !== pages.length) problems.push('page ids are not unique');
  for (const page of pages) {
    const cells = list(page.mxGraphModel?.root?.mxCell);
    const ids = new Set();
    for (const cell of cells) {
      if (ids.has(cell.id)) problems.push(`${page.name}: duplicate id "${cell.id}"`);
      ids.add(cell.id);
    }
    const vertices = new Set(cells.filter((cell) => cell.vertex === '1').map((cell) => cell.id));
    if (vertices.size === 0) problems.push(`${page.name}: no shapes`);
    for (const cell of cells.filter((item) => item.edge === '1')) {
      for (const end of ['source', 'target']) {
        if (!vertices.has(cell[end])) problems.push(`${page.name}: edge "${cell.id}" has no ${end}`);
      }
      if (!String(cell.value ?? '').trim()) problems.push(`${page.name}: edge "${cell.id}" has no label`);
    }
  }
  return problems;
}
