import { jsonLanguage } from '@codemirror/lang-json';

/*
 * Reads JSON that may be half typed. `JSON.parse` gives up at the first mistake, but hints and
 * suggestions are needed most while the text is still incomplete.
 */
export type JsonNode = ReturnType<typeof jsonLanguage.parser.parse>['topNode'];
export type JsonPath = (string | number)[];
export interface Range {
  from: number;
  to: number;
}

const SCALARS = ['String', 'Number', 'True', 'False', 'Null'];
const isScalar = (node: JsonNode) => SCALARS.includes(node.name);
const isValue = (node: JsonNode) =>
  isScalar(node) || node.name === 'Object' || node.name === 'Array';

function valuesIn(parent: JsonNode): JsonNode[] {
  const values: JsonNode[] = [];
  for (let child = parent.firstChild; child; child = child.nextSibling) {
    if (isValue(child)) values.push(child);
  }
  return values;
}

export const parseTree = (text: string): JsonNode => jsonLanguage.parser.parse(text).topNode;
export const propertiesOf = (object: JsonNode) => object.getChildren('Property');

function stringAt(text: string, { from, to }: Range): string {
  try {
    return String(JSON.parse(text.slice(from, to)));
  } catch {
    return text.slice(from, to);
  }
}

function keyOf(text: string, property: JsonNode): string {
  const name = property.getChild('PropertyName');
  return name ? stringAt(text, name) : '';
}

/** The value of a node, without the parts that are not valid yet. */
export function readValue(text: string, node: JsonNode | undefined): unknown {
  switch (node?.name) {
    case 'JsonText':
      return readValue(text, valuesIn(node)[0]);
    case 'Object': {
      // No prototype, so a "__proto__" key is only a key.
      const object = Object.create(null) as Record<string, unknown>;
      for (const property of propertiesOf(node)) {
        object[keyOf(text, property)] = readValue(text, valuesIn(property)[0]);
      }
      return object;
    }
    case 'Array':
      return valuesIn(node).map((item) => readValue(text, item));
    case 'String':
      return stringAt(text, node);
    case 'Number':
      return Number(text.slice(node.from, node.to));
    case 'True':
      return true;
    case 'False':
      return false;
    case 'Null':
      return null;
    default:
      return undefined;
  }
}

/** The text to point at for a path, or for the closest part above it that exists. */
export function rangeOf(text: string, path: readonly PropertyKey[]): Range {
  let value = valuesIn(parseTree(text))[0];
  let range: Range = { from: value?.from ?? 0, to: value?.to ?? text.length };
  for (const key of path) {
    let next: JsonNode | undefined;
    if (value?.name === 'Object') {
      // `JSON.parse` keeps the last of two equal keys.
      const property = propertiesOf(value)
        .filter((item) => keyOf(text, item) === key)
        .at(-1);
      next = property && valuesIn(property)[0];
      // A whole object would underline half the editor, so its name stands for it.
      const target = next && isScalar(next) ? next : property?.getChild('PropertyName');
      if (target) range = target;
    } else if (value?.name === 'Array') {
      next = valuesIn(value)[Number(key)];
      if (next) range = next;
    }
    if (!next) break;
    value = next;
  }
  return { from: range.from, to: range.to };
}

export interface Place {
  /** Path to the property, array item or object that the cursor is on. */
  path: JsonPath;
  /** Set when the cursor is on the name of a property. */
  name: JsonNode | undefined;
  value: JsonNode | undefined;
  /** The closest object around the cursor. */
  object: JsonNode | undefined;
  objectPath: JsonPath;
}

function pathTo(text: string, node: JsonNode): JsonPath {
  const path: JsonPath = [];
  for (let child = node; child.parent; child = child.parent) {
    const { parent, from } = child;
    if (child.name === 'Property') path.unshift(keyOf(text, child));
    else if (parent.name === 'Array') {
      path.unshift(valuesIn(parent).findIndex((item) => item.from === from));
    }
  }
  return path;
}

/** True when the cursor comes right after a colon, where a value belongs. */
export const isAfterColon = (text: string, position: number) =>
  /"[^\S\n]*:[^\S\n]*$/.test(text.slice(0, position));

export function locate(text: string, position: number): Place {
  const top = parseTree(text);
  const left = top.resolveInner(position, -1);
  const onToken = isScalar(left) || ['PropertyName', '{', '}', '[', ']'].includes(left.name);
  let node: JsonNode =
    onToken || isAfterColon(text, position) ? left : top.resolveInner(position, 1);
  while (node.parent && !isValue(node) && !['Property', 'PropertyName'].includes(node.name)) {
    node = node.parent;
  }

  const name = node.name === 'PropertyName' ? node : undefined;
  const target = name?.parent ?? node;
  const value = isValue(target) ? target : valuesIn(target)[0];
  let object = value?.name === 'Object' ? value : target.parent;
  while (object && object.name !== 'Object') object = object.parent;
  return {
    path: pathTo(text, target),
    name,
    value,
    object: object ?? undefined,
    objectPath: object ? pathTo(text, object) : [],
  };
}
