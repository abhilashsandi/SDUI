import { Screen, ScreenEnvelope } from '@sdui/schema';
import { parseTree, rangeOf, type JsonNode, type Range } from './json-tree';

export interface Problem extends Range {
  line: number;
  /** Where in the JSON, such as "offer > props > gap". Empty for a typing mistake. */
  where: string;
  message: string;
}

export interface Checked {
  /** Set when the app could show it, even if the server would not have sent it. */
  screen?: ScreenEnvelope;
  problems: Problem[];
}

const lineAt = (text: string, position: number) => text.slice(0, position).split('\n').length;

/** Reads the text the way the app would, and lists what the contract does not allow. */
export function checkDraft(text: string): Checked {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    return { problems: [syntaxProblem(text, error)] };
  }
  const strict = Screen.safeParse(value);
  const lenient = ScreenEnvelope.safeParse(value);
  const problems = (strict.error?.issues ?? []).map(({ path, message }) => {
    const range = rangeOf(text, path);
    // Inside the spec, the place is named from the element on: "offer > props > gap".
    const inSpec = path[0] === 'spec' ? path.slice(1) : path;
    const shown = inSpec[0] === 'elements' && inSpec.length > 1 ? inSpec.slice(1) : inSpec;
    return {
      ...range,
      line: lineAt(text, range.from),
      where: shown.map(String).join(' > '),
      message,
    };
  });
  return { ...(lenient.success && { screen: lenient.data }), problems };
}

function firstError(node: JsonNode): JsonNode | undefined {
  if (node.type.isError) return node;
  for (let child = node.firstChild; child; child = child.nextSibling) {
    const found = firstError(child);
    if (found) return found;
  }
  return undefined;
}

/** Says how to fix the usual mistakes, which `JSON.parse` words differently in each browser. */
function syntaxProblem(text: string, error: unknown): Problem {
  const at = (from: number, to: number, message: string): Problem => ({
    from,
    to: Math.min(Math.max(to, from + 1), text.length),
    line: lineAt(text, from),
    where: '',
    message,
  });
  const node = firstError(parseTree(text));
  if (!node) return at(0, 0, error instanceof Error ? error.message : 'This is not valid JSON.');

  const { from, to } = node;
  const before = text.slice(0, from).trimEnd();
  const last = Math.max(before.length - 1, 0);
  const previous = before.at(-1) ?? '';
  const next = text.slice(from).trimStart().charAt(0);

  if (next === '') return at(last, 0, 'The JSON ends too early. Add the missing } or ].');
  if (previous === ',' && (next === '}' || next === ']')) {
    return at(last, 0, `Remove this comma. There is none after the last item before ${next}.`);
  }
  if (next === '"' && to > from) return at(from, to, 'Close this text with a double quote (").');
  if (previous === ':') {
    return at(from, to, 'A value belongs here: "text", a number, true, false, { } or [ ].');
  }
  if (/["{[\d-]/.test(next) && /["}\]\w]/.test(previous)) return at(last, 0, 'Add a comma after this.');
  if (/[\w']/.test(next)) return at(from, to, 'Put names and text in double quotes (").');
  return at(from, to, `${next} is not expected here. Check what comes just before it.`);
}
