/* Builds one uncompressed draw.io file with a page per view. The output depends only on the input. */
import { parseFlowchart, parseSequence } from './parse.mjs';

const escape = (text) =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
/** Labels are HTML in draw.io (`html=1`), inside an XML attribute. */
const value = (text) => escape(escape(text).replaceAll('\n', '<br>'));
const style = (entries) =>
  Object.entries(entries)
    .filter(([, item]) => item !== undefined)
    .map(([key, item]) => `${key}=${item};`)
    .join('');

const vertex = (id, text, css, { x, y, width, height }) =>
  `<mxCell id="${id}" value="${value(text)}" style="${style({ html: 1, ...css })}" vertex="1" parent="1">` +
  `<mxGeometry x="${x}" y="${y}" width="${width}" height="${height}" as="geometry"/></mxCell>`;

const edge = (id, text, css, source, target, points = []) => {
  const path = points.map(([x, y]) => `<mxPoint x="${x}" y="${y}"/>`).join('');
  return (
    `<mxCell id="${id}" value="${value(text)}" style="${style({ html: 1, ...css })}" edge="1" parent="1" ` +
    `source="${source}" target="${target}"><mxGeometry relative="1" as="geometry">` +
    `${path && `<Array as="points">${path}</Array>`}</mxGeometry></mxCell>`
  );
};

const PLAIN_TEXT = { fillColor: 'none', strokeColor: 'none', align: 'left' };
const COLUMN = 380;
const ROW = 170;

function flowchartCells(page, source) {
  const { nodes, edges, legend } = parseFlowchart(source);
  const cells = nodes.map((node) =>
    vertex(
      `${page}-${node.id}`,
      node.label,
      {
        shape: node.cylinder ? 'cylinder3' : undefined,
        rounded: node.cylinder ? undefined : 1,
        whiteSpace: 'wrap',
        fillColor: node.style?.fill ?? '#ffffff',
        strokeColor: node.style?.stroke ?? '#555555',
        fontColor: '#111111',
        dashed: node.planned ? 1 : undefined,
      },
      { x: node.column * COLUMN, y: node.row * ROW, width: 220, height: 90 },
    ),
  );
  const links = edges.map((link, index) =>
    edge(
      `${page}-e${index}`,
      link.label,
      {
        rounded: 1,
        endArrow: 'block',
        endFill: 1,
        fontSize: 10,
        labelBackgroundColor: '#ffffff',
        dashed: link.dashed ? 1 : undefined,
      },
      `${page}-${link.from}`,
      `${page}-${link.to}`,
    ),
  );
  const keys = nodes.filter((node) => node.id.startsWith('key'));
  if (legend && keys.length > 0) {
    const top = Math.min(...keys.map((node) => node.row)) * ROW - 36;
    const box = { x: 0, y: top, width: 600, height: 24 };
    cells.push(vertex(`${page}-legend`, legend, { ...PLAIN_TEXT, fontStyle: 1 }, box));
  }
  return [...cells, ...links];
}

const LANE = 270;
const HEAD = 60;
const STEP = 62;

function sequenceCells(page, source) {
  const { participants, items } = parseSequence(source);
  const center = (id) => {
    const index = participants.findIndex((item) => item.id === id);
    if (index < 0) throw new Error(`unknown participant "${id}"`);
    return index * LANE + 90;
  };
  const width = participants.length * LANE;
  const frames = [];
  const rows = [];
  const open = [];
  let y = HEAD + 20;
  items.forEach((item, index) => {
    const id = `${page}-i${index}`;
    if (item.type === 'open') {
      open.push({ id, label: item.label, y });
      y += 40;
    } else if (item.type === 'branch') {
      const box = { x: 0, y, width, height: 24 };
      rows.push(vertex(id, `---- ${item.label} ----`, { ...PLAIN_TEXT, fontStyle: 2 }, box));
      y += 40;
    } else if (item.type === 'close') {
      const frame = open.pop();
      const inset = open.length * 12;
      const box = { x: inset, y: frame.y, width: width - 2 * inset, height: y - frame.y };
      const css = { rounded: 0, fillColor: 'none', strokeColor: '#777777', align: 'left' };
      frames.push(vertex(frame.id, frame.label, { ...css, verticalAlign: 'top', fontStyle: 1 }, box));
      y += 14;
    } else if (item.type === 'note') {
      const x = center(item.from) - 80;
      const box = { x, y, width: center(item.to) - x + 80, height: 36 };
      const css = { shape: 'note', size: 12, whiteSpace: 'wrap', fillColor: '#fff9c4' };
      rows.push(vertex(id, item.label, css, box));
      y += 56;
    } else {
      y += 18;
      rows.push({ id, y, item });
      y += item.from === item.to ? STEP : STEP - 18;
    }
  });
  const height = y + 20;
  const lanes = participants.map((participant) => {
    const css = {
      shape: 'umlLifeline',
      perimeter: 'lifelinePerimeter',
      size: HEAD,
      whiteSpace: 'wrap',
      fillColor: hex(participant.layer?.color),
    };
    const text = `${participant.label}\n(${participant.layer?.name})`;
    const box = { x: center(participant.id) - 90, y: 0, width: 180, height };
    return vertex(`${page}-${participant.id}`, text, css, box);
  });
  const cells = rows.map((row) => {
    if (typeof row === 'string') return row;
    const { id, y: top, item } = row;
    const self = item.from === item.to;
    const bottom = self ? top + 30 : top;
    const css = {
      endArrow: item.reply ? 'open' : 'block',
      dashed: item.reply ? 1 : undefined,
      fontSize: 11,
      labelBackgroundColor: '#ffffff',
      verticalAlign: self ? 'middle' : 'bottom',
      align: self ? 'left' : 'center',
      exitX: 0.5,
      exitY: (top / height).toFixed(5),
      exitPerimeter: 0,
      entryX: 0.5,
      entryY: (bottom / height).toFixed(5),
      entryPerimeter: 0,
    };
    const x = center(item.from) + 40;
    const points = self ? [[x, top], [x, bottom]] : [];
    return edge(id, item.label, css, `${page}-${item.from}`, `${page}-${item.to}`, points);
  });
  // Frames first, so that they lie behind the lifelines and messages.
  return [...frames, ...lanes, ...cells];
}

const hex = (rgb = 'rgb(255,255,255)') =>
  `#${rgb
    .match(/\d+/g)
    .map((part) => Number(part).toString(16).padStart(2, '0'))
    .join('')}`;

/** `views` holds each view's file name, page title and Mermaid source. */
export function buildDrawio(views) {
  const pages = views.map(({ file, title, source }) => {
    const sequence = /^sequenceDiagram$/m.test(source);
    const cells = (sequence ? sequenceCells : flowchartCells)(file, source);
    return [
      `  <diagram id="${file}" name="${escape(title)}">`,
      '    <mxGraphModel grid="1" gridSize="10" page="0">',
      '      <root>',
      '        <mxCell id="0"/>',
      '        <mxCell id="1" parent="0"/>',
      ...cells.map((cell) => `        ${cell}`),
      '      </root>',
      '    </mxGraphModel>',
      '  </diagram>',
    ].join('\n');
  });
  return `<mxfile host="sdui-diagrams">\n${pages.join('\n')}\n</mxfile>\n`;
}
