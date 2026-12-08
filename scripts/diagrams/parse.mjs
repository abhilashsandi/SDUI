/*
 * Reads the subset of Mermaid that the sources in docs/architecture use, so that the draw.io file is
 * built from the same text. A line outside the subset is an error, never silently left out.
 */
const label = (text) => text.replaceAll('<br/>', '\n');

const AT = /^%% at (\w+) (-?\d+) (-?\d+)$/;
const NODE = /^(\w+)(\[\(|\[)"([^"]+)"(?:\)\]|\])(?::::(\w+))?$/;
const EDGE = /^(\w+) (--|-\.) "([^"]+)" (?:-->|\.->) (\w+)$/;

export function parseFlowchart(source) {
  const nodes = new Map();
  const edges = [];
  const places = new Map();
  const styles = new Map();
  const planned = new Set();
  let legend;
  for (const line of source.split('\n').map((item) => item.trim())) {
    let match;
    if ((match = AT.exec(line))) places.set(match[1], [Number(match[2]), Number(match[3])]);
    else if ((match = /^classDef (\w+) (.+)$/.exec(line))) {
      styles.set(match[1], Object.fromEntries(match[2].split(',').map((pair) => pair.split(':'))));
    } else if ((match = NODE.exec(line))) {
      const [, id, shape, text, layer] = match;
      nodes.set(id, { id, label: label(text), layer, cylinder: shape === '[(' });
    } else if ((match = EDGE.exec(line))) {
      const [, from, kind, text, to] = match;
      edges.push({ from, to, label: label(text), dashed: kind === '-.' });
    } else if ((match = /^class ([\w,]+) planned$/.exec(line))) {
      for (const id of match[1].split(',')) planned.add(id);
    } else if ((match = /^subgraph legend\["([^"]+)"\]$/.exec(line))) {
      legend = match[1];
    } else if (!/^(|%%.*|flowchart (LR|TB)|direction (LR|TB)|end|\w+( ~~~ \w+)+)$/.test(line)) {
      throw new Error(`unsupported flowchart line: ${line}`);
    }
  }
  const taken = new Set();
  for (const node of nodes.values()) {
    const at = places.get(node.id);
    if (!at) throw new Error(`node "${node.id}" has no "%% at" position`);
    [node.column, node.row] = at;
    if (taken.has(String(at))) throw new Error(`node "${node.id}" shares its position`);
    taken.add(String(at));
    node.style = styles.get(node.layer);
    node.planned = planned.has(node.id);
  }
  return { nodes: [...nodes.values()], edges, legend };
}

const MESSAGE = /^(\w+)(->>|-->>)(\w+): (.+)$/;

/** Participants and, top to bottom, the notes, messages and frames of a sequence diagram. */
export function parseSequence(source) {
  const participants = [];
  const items = [];
  const open = [];
  let layer;
  for (const line of source.split('\n').map((item) => item.trim())) {
    let match;
    if ((match = /^box (rgb\([\d,]+\)) (.+)$/.exec(line))) {
      layer = { color: match[1], name: match[2] };
      open.push('box');
    } else if ((match = /^participant (\w+) as (.+)$/.exec(line))) {
      participants.push({ id: match[1], label: label(match[2]), layer });
    } else if ((match = MESSAGE.exec(line))) {
      const [, from, arrow, to, text] = match;
      items.push({ type: 'message', from, to, label: label(text), reply: arrow === '-->>' });
    } else if ((match = /^Note over (\w+),(\w+): (.+)$/.exec(line))) {
      items.push({ type: 'note', from: match[1], to: match[2], label: label(match[3]) });
    } else if ((match = /^(par|alt|opt) (.+)$/.exec(line))) {
      open.push(match[1]);
      items.push({ type: 'open', label: `${match[1]}: ${match[2]}` });
    } else if ((match = /^(and|else) (.+)$/.exec(line))) {
      items.push({ type: 'branch', label: `${match[1]}: ${match[2]}` });
    } else if (line === 'end') {
      if (open.pop() === 'box') layer = undefined;
      else items.push({ type: 'close' });
    } else if (!/^(|%%.*|sequenceDiagram)$/.test(line)) {
      throw new Error(`unsupported sequence line: ${line}`);
    }
  }
  return { participants, items };
}
