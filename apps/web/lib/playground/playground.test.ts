import { COMPONENT_TYPES } from '@sdui/schema';
import { describe, expect, it } from 'vitest';
import { checkDraft } from './check';
import { componentExamples, screenExamples } from './examples';
import { hintAt, propsOf, suggestAt, type Edit } from './hints';

const [offer, form, unknown] = screenExamples.map((example) => example.text) as [
  string,
  string,
  string,
];

function apply(text: string, edit: Edit | undefined) {
  if (!edit) throw new Error('nothing to apply');
  return text.slice(0, edit.from) + edit.insert + text.slice(edit.to);
}
/** The cursor goes where the first "|" is. */
function at(marked: string): [string, number] {
  const position = marked.indexOf('|');
  expect(position).toBeGreaterThanOrEqual(0);
  return [marked.slice(0, position) + marked.slice(position + 1), position];
}
const props = (type: string, marked: string) =>
  at(`{"spec": {"root": "a", "elements": {"a": {"type": "${type}", "props": ${marked}}}}}`);
const labels = (place: [string, number]) => suggestAt(...place)?.items.map((item) => item.label);

describe('examples', () => {
  it.each([...screenExamples.slice(0, 2), ...componentExamples])('$name is valid', ({ text }) => {
    expect(checkDraft(text).problems).toEqual([]);
  });

  it('shows the screen with an unknown component although the contract rejects it', () => {
    const { screen, problems } = checkDraft(unknown);
    expect(screen).toBeDefined();
    expect(problems.map((problem) => problem.where)).toEqual(['promo > type']);
  });
});

describe('checkDraft', () => {
  it('points at the value that is not allowed', () => {
    const text = offer.replace('"lg"', '"huge"');
    const [problem] = checkDraft(text).problems;
    expect(problem?.where).toBe('page > props > gap');
    expect(text.slice(problem?.from, problem?.to)).toBe('"huge"');
    expect(text.split('\n')[(problem?.line ?? 0) - 1]).toContain('"gap": "huge"');
  });

  it('points at the closest name when the part itself is missing', () => {
    const text = offer.replace(/"title": "This week",/, '');
    const [problem] = checkDraft(text).problems;
    expect(text.slice(problem?.from, problem?.to)).toBe('"props"');
  });

  it.each([
    ['{"a": 1,}', /Remove this comma/, ','],
    ['{"a": 1\n"b": 2}', /Add a comma/, '1'],
    ['{"a": "x\n}', /Close this text/, '"x'],
    ['{"a": }', /A value belongs here/, '}'],
    ['{a: 1}', /double quotes/, 'a'],
    ['{"a": 1', /ends too early/, '1'],
    ['', /ends too early/, ''],
  ])('explains the mistake in %j', (text, message, pointsAt) => {
    const { screen, problems } = checkDraft(text);
    expect(screen).toBeUndefined();
    expect(problems).toHaveLength(1);
    expect(problems[0]?.message).toMatch(message);
    expect(text.slice(problems[0]?.from, problems[0]?.to)).toBe(pointsAt);
  });

  it.each(['null', '[]', '"text"', '{}', '{"__proto__": {}}'])('has no screen for %s', (text) => {
    const { screen, problems } = checkDraft(text);
    expect(screen).toBeUndefined();
    expect(problems.length).toBeGreaterThan(0);
  });
});

describe('hintAt', () => {
  it('explains a prop and changes it to another allowed value', () => {
    const hint = hintAt(offer, offer.indexOf('"lg"') + 1);
    expect(hint.path).toEqual(['spec', 'elements', 'page', 'props', 'gap']);
    expect(hint.doc).toBe('Space between the children.');
    expect(hint.options.find((option) => option.current)?.label).toBe('lg');
    const xl = hint.options.find((option) => option.label === 'xl');
    expect(apply(offer, xl?.edit)).toBe(offer.replace('"lg"', '"xl"'));
  });

  it.each([
    ['"badge": "New",|', 'badge'],
    ['"props": { "gap": "lg" }|', 'props'],
    ['"props": { "gap": "lg" },|', 'props'],
  ])('explains the line when the cursor is at the end of %s', (marked, name) => {
    const [end] = at(marked);
    expect(hintAt(offer, offer.indexOf(end) + end.length).path.at(-1)).toBe(name);
  });

  it.each([
    ['Offer screen', offer],
    ['Form', form],
  ])('offers only additions that keep the %s valid', (_, text) => {
    let added = 0;
    for (let position = 0; position <= text.length; position += 5) {
      for (const { edit } of hintAt(text, position).additions) {
        added += 1;
        expect(checkDraft(apply(text, edit)).problems).toEqual([]);
      }
    }
    expect(added).toBeGreaterThan(0);
  });

  it('explains every named part of the examples', () => {
    for (const text of [offer, form]) {
      for (const { index } of text.matchAll(/"\w+":/g)) {
        expect(hintAt(text, index + 1).doc, text.slice(index, index + 20)).toBeTruthy();
      }
    }
  });

  it('never throws, wherever the text is cut off', { timeout: 30_000 }, () => {
    for (let end = 0; end <= form.length; end += 1) {
      const text = form.slice(0, end);
      expect(() => [hintAt(text, end), suggestAt(text, end), checkDraft(text)]).not.toThrow();
    }
  });
});

describe('suggestAt', () => {
  it('suggests the props that are not there yet', () => {
    const place = props('Text', '{"text": "Hi", "|"}');
    expect(labels(place)).toEqual(['typography', 'color']);
    const color = suggestAt(...place)?.items[1];
    expect(apply(place[0], color?.edit)).toContain('{"text": "Hi", "color": "default"}');
  });

  it('keeps the value when a name is replaced', () => {
    const place = props('Text', '{"t|ex": "Hi"}');
    const text = suggestAt(...place)?.items.find((item) => item.label === 'text');
    expect(apply(place[0], text?.edit)).toContain('{"text": "Hi"}');
  });

  it('suggests values inside quotes and after a colon', () => {
    expect(labels(props('Button', '{"emphasis": "|"}'))).toEqual(['primary', 'secondary', 'tertiary']);
    expect(labels(props('Button', '{"disabled": |}'))).toEqual(['true', 'false']);
  });

  it('suggests fields that belong to the action', () => {
    const place = at('{"spec": {"elements": {"a": {"on": {"press": {"action": "navigate", "params": {"|"}}}}}}}');
    expect(labels(place)).toEqual(['route', 'params']);
    const binding = at('{"spec": {"elements": {"a": {"on": {"press": {"action": "callApi", "|"}}}}}}');
    expect(labels(binding)).toEqual(['params', 'onSuccess', 'onError']);
  });

  it('suggests only children that are not used yet', () => {
    const place = at(
      '{"spec": {"root": "a", "elements": {"a": {"children": ["b", "|"]}, "b": {}, "c": {}}}}',
    );
    expect(labels(place)).toEqual(['c']);
  });
});

it('the reference explains every prop of every component', () => {
  for (const type of COMPONENT_TYPES) {
    expect(propsOf(type).length).toBeGreaterThan(0);
    for (const field of propsOf(type)) expect(field.doc, `${type}.${field.name}`).toBeTruthy();
  }
});
