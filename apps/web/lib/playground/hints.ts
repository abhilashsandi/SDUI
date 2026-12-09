import { catalog, isComponentType, Screen, type ComponentType } from '@sdui/schema';
import { z } from 'zod';
import { sampleImageUrls } from '../web-registry';
import * as docs from './docs';
import {
  isAfterColon,
  locate,
  parseTree,
  propertiesOf,
  readValue,
  type JsonNode,
  type JsonPath,
} from './json-tree';

/** The parts of JSON Schema that the contract uses. */
interface Schema {
  anyOf?: Schema[];
  type?: string | string[];
  const?: unknown;
  enum?: unknown[];
  properties?: Record<string, Schema>;
  required?: string[];
  additionalProperties?: boolean | Schema;
  items?: Schema;
  oneOf?: Schema[];
}

export interface Edit {
  from: number;
  to: number;
  insert: string;
}

const screenSchema = z.toJSONSchema(Screen) as Schema;
const propSchemas = Object.fromEntries(
  Object.entries(catalog).map(([type, props]) => [type, z.toJSONSchema(props)]),
) as Record<string, Schema>;

type JsonObject = Record<string, unknown>;
const isObject = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const own = <T>(record: Record<string, T> | undefined, key: unknown): T | undefined =>
  record && typeof key === 'string' && Object.hasOwn(record, key) ? record[key] : undefined;

function valueAt(root: unknown, path: JsonPath): unknown {
  let value = root;
  for (const key of path) {
    value = Array.isArray(value) ? value[Number(key)] : isObject(value) ? own(value, key) : undefined;
  }
  return value;
}

const typeAt = (root: unknown, path: JsonPath) => valueAt(root, [...path, 'type']);

/** Every alternative of a union, flattened. */
function alternatives(schema: Schema): Schema[] {
  const list = schema.anyOf ?? schema.oneOf;
  return list ? list.flatMap(alternatives) : [schema];
}

/**
 * Picks the alternative of a union that fits the value here. An action has one of several
 * shapes, and its `action` says which. A list of actions is an array.
 */
function narrow(schema: Schema | undefined, value: unknown): Schema | undefined {
  if (!schema?.anyOf && !schema?.oneOf) return schema;
  const all = alternatives(schema);
  if (Array.isArray(value)) return all.find((option) => option.type === 'array') ?? schema;
  const actions = all.filter((option) => option.properties?.action?.const !== undefined);
  if (actions.length === 0) {
    return all.find((option) => (option.type === 'object') === isObject(value)) ?? all[0];
  }
  const names = actions.map((option) => option.properties?.action?.const);
  const match = actions[names.indexOf(isObject(value) ? value.action : undefined)];
  return {
    properties: { ...match?.properties, action: { type: 'string', enum: names } },
    required: match?.required ?? ['action'],
  };
}

/** Paths into one element: `spec > elements > <name> > ...`. */
const isElements = (path: JsonPath) => path[0] === 'spec' && path[1] === 'elements';

function schemaAt(root: unknown, path: JsonPath): Schema | undefined {
  const key = path.at(-1);
  if (key === undefined) return screenSchema;
  const above = path.slice(0, -1);
  if (above.length === 3 && isElements(above) && key === 'props') {
    return own(propSchemas, typeAt(root, above));
  }
  const parent = schemaAt(root, above);
  const others = parent?.additionalProperties;
  const schema =
    typeof key === 'number'
      ? parent?.items
      : (own(parent?.properties, key) ?? (typeof others === 'object' ? others : undefined));
  return narrow(schema, valueAt(root, path));
}

function explain(root: unknown, path: JsonPath): string | undefined {
  const [area, section, id, part, ...rest] = path;
  if (area === undefined) return 'The whole screen.';
  if (area !== 'spec') return own(docs.screenDocs, area);
  if (section === undefined) return docs.screenDocs.spec;
  if (section !== 'elements' || id === undefined) return own(docs.specDocs, section);

  const type = typeAt(root, ['spec', 'elements', id]);
  const about = own(docs.componentDocs, type);
  if (part === undefined) return about ?? 'An element of the screen.';
  if (part === 'type' && about) return `${about} ${docs.elementDocs.type}`;

  const name = rest.at(-1);
  if (name === undefined || part === 'children') return own(docs.elementDocs, part);
  if (typeof name === 'string' && name.startsWith('$')) return own(docs.expressionDocs, name);
  if (part === 'props') {
    return typeof type === 'string' && isComponentType(type)
      ? own(docs.propDocs[type], name)
      : undefined;
  }
  if (part !== 'on') return undefined;
  if (rest.length === 1) return own(docs.eventDocs, name);
  const above = path.at(-2);
  if (name === 'action') return own(docs.actionDocs, valueAt(root, path)) ?? docs.bindingDocs.action;
  if (typeof name === 'number' || name === 'onSuccess' || name === 'onError') {
    return own(docs.actionDocs, valueAt(root, [...path, 'action'])) ?? own(docs.bindingDocs, name);
  }
  if (above === 'body') return 'A value to send.';
  if (above === 'params') return own(docs.paramDocs, name);
  return own(docs.bindingDocs, name);
}

/** Elements that nothing points to yet: each may be used only once. */
function unusedIds(root: unknown): string[] {
  const elements = valueAt(root, ['spec', 'elements']);
  if (!isObject(elements)) return [];
  const used = new Set([valueAt(root, ['spec', 'root'])]);
  for (const id of Object.keys(elements)) {
    const children = valueAt(elements, [id, 'children']);
    if (Array.isArray(children)) children.forEach((child) => used.add(child));
  }
  return Object.keys(elements).filter((id) => !used.has(id));
}

/** Every value that fits here, if they can be listed. */
function optionsAt(root: unknown, path: JsonPath): unknown[] {
  const schema = schemaAt(root, path);
  if (schema?.enum) return schema.enum;
  if (schema?.type === 'boolean') return [true, false];
  const [, section, , part, name] = path;
  if (path[0] === 'spec' && section === 'root') {
    return Object.keys(Object(valueAt(root, ['spec', 'elements'])) as object);
  }
  if (!isElements(path) || part === undefined) return [];
  if (part === 'props' && (name === 'url' || name === 'imageUrl')) return sampleImageUrls;
  if (part === 'children' && name !== undefined) {
    const current = valueAt(root, path);
    return [...new Set([...(current ? [current] : []), ...unusedIds(root)])];
  }
  return [];
}

const hello = { action: 'toast', params: { message: 'Hello' } };
const samples: JsonObject = {
  on: { press: hello },
  press: hello,
  submit: hello,
  onSuccess: hello,
  onError: { action: 'toast', params: { message: 'That did not work', color: 'danger' } },
  value: { $bindState: '/form/field' },
  state: {},
  imageUrl: sampleImageUrls[0],
  badge: 'New',
  expiresLabel: 'Ends on Sunday',
  description: 'A short description',
  subtitle: 'A short subtitle',
  message: 'A short message',
  placeholder: 'Type here',
  maxLength: 40,
};

export interface Field {
  name: string;
  required: boolean;
  doc: string | undefined;
  options: unknown[];
  /** A value to start from, or undefined if there is no sensible one. */
  sample: unknown;
}

function fieldsOf(root: unknown, path: JsonPath): Field[] {
  const schema = schemaAt(root, path);
  return Object.entries(schema?.properties ?? {}).map(([name, field]) => ({
    name,
    required: schema?.required?.includes(name) ?? false,
    doc: explain(root, [...path, name]),
    options: optionsAt(root, [...path, name]),
    sample:
      own(samples, name) ?? field.enum?.[0] ?? (field.type === 'boolean' ? true : undefined),
  }));
}

/** The fields an object could still get. */
function missingFields(root: unknown, path: JsonPath): Field[] {
  const present = Object(valueAt(root, path)) as object;
  return fieldsOf(root, path).filter((field) => !Object.hasOwn(present, field.name));
}

/** The props of one component, for the reference list. */
export const propsOf = (type: ComponentType): Field[] =>
  fieldsOf({ spec: { elements: { item: { type } } } }, ['spec', 'elements', 'item', 'props']);

const property = (name: string, value: unknown) =>
  `${JSON.stringify(name)}: ${JSON.stringify(value)}`;

function addProperty(text: string, object: JsonNode, { name, sample }: Field): Edit {
  const last = propertiesOf(object).at(-1);
  if (!last) return { from: object.from + 1, to: object.from + 1, insert: property(name, sample) };

  const at = { from: last.to, to: last.to };
  const indent = text.slice(text.lastIndexOf('\n', last.from) + 1, last.from);
  if (indent.trim() !== '') return { ...at, insert: `, ${property(name, sample)}` };
  const value = JSON.stringify(sample, null, 2).replaceAll('\n', `\n${indent}`);
  return { ...at, insert: `,\n${indent}${JSON.stringify(name)}: ${value}` };
}

export interface Hint {
  path: JsonPath;
  doc: string | undefined;
  required: boolean;
  /** Values that fit here, each with the edit that puts it there. */
  options: { label: string; current: boolean; edit: Edit }[];
  /** Properties that the object around the cursor could also have. */
  additions: { name: string; doc: string | undefined; edit: Edit }[];
}

/** Explains the part of the JSON that the cursor is on. */
export function hintAt(text: string, position: number): Hint {
  const root = readValue(text, parseTree(text));
  // At the end of a line, the comma belongs to what comes before it.
  const cursor = text[position - 1] === ',' ? position - 1 : position;
  const { path, value, object, objectPath } = locate(text, cursor);
  const name = path.at(-1);
  const parent = schemaAt(root, path.slice(0, -1));
  return {
    path,
    doc: explain(root, path),
    required: typeof name === 'string' && (parent?.required?.includes(name) ?? false),
    options: value
      ? optionsAt(root, path).map((option) => ({
          label: String(option),
          current: option === valueAt(root, path),
          edit: { from: value.from, to: value.to, insert: JSON.stringify(option) },
        }))
      : [],
    additions: object
      ? missingFields(root, objectPath)
          .filter((field) => field.sample !== undefined)
          .map((field) => ({
            name: field.name,
            doc: field.doc,
            edit: addProperty(text, object, field),
          }))
      : [],
  };
}

export interface Suggestions {
  /** The text that what is typed so far is compared with. */
  from: number;
  to: number;
  items: { label: string; info: string | undefined; detail: string | undefined; edit: Edit }[];
}

/** What could be typed at the cursor: names of properties, or values. */
export function suggestAt(text: string, position: number): Suggestions | undefined {
  const root = readValue(text, parseTree(text));
  const { path, name, value, object, objectPath } = locate(text, position);
  const here = { from: position, to: position };

  if (name) {
    const above = path.slice(0, -1);
    const hasValue = /^\s*:/.test(text.slice(name.to));
    const fields = fieldsOf(root, above).filter(
      (field) => field.name === path.at(-1) || missingFields(root, above).some((f) => f.name === field.name),
    );
    return {
      from: name.from + 1,
      to: name.to - 1,
      items: fields.map((field) => ({
        label: field.name,
        info: field.doc,
        detail: field.required ? 'required' : undefined,
        edit: {
          from: name.from,
          to: name.to,
          insert: hasValue ? JSON.stringify(field.name) : property(field.name, field.sample ?? ''),
        },
      })),
    };
  }

  const scalar = value && value.name !== 'Object' && value.name !== 'Array' ? value : undefined;
  const typed = scalar && scalar.from <= position && position <= scalar.to ? scalar : undefined;
  if (typed || isAfterColon(text, position)) {
    const { from, to } = typed ?? here;
    const quote = typed?.name === 'String' ? 1 : 0;
    const last = path.at(-1);
    const types = last === 'type' ? docs.componentDocs : last === 'action' ? docs.actionDocs : {};
    return {
      from: from + quote,
      to: to - quote,
      items: optionsAt(root, path).map((option) => ({
        label: String(option),
        info: own<string>(types, option),
        detail: undefined,
        edit: { from, to, insert: JSON.stringify(option) },
      })),
    };
  }

  // An empty place between properties.
  if (!object || value?.name === 'Array') return undefined;
  return {
    ...here,
    items: missingFields(root, objectPath).map((field) => ({
      label: field.name,
      info: field.doc,
      detail: field.required ? 'required' : undefined,
      edit: { ...here, insert: property(field.name, field.sample ?? '') },
    })),
  };
}
