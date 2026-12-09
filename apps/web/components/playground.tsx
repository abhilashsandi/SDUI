'use client';

import { Renderer } from '@sdui/renderer-web';
import { useMemo, useRef, useState } from 'react';
import { checkDraft, type Problem } from '../lib/playground/check';
import { componentExamples, screenExamples, type Example } from '../lib/playground/examples';
import { hintAt, type Edit, type Hint } from '../lib/playground/hints';
import { webRegistry } from '../lib/web-registry';
import { useAnnouncedActions, useInteractive } from './announced-actions';
import { JsonEditor, type JsonEditorHandle } from './json-editor';
import { PlaygroundGuide } from './playground-guide';

const MAX_PROBLEMS = 5;
const allExamples = [...screenExamples, ...componentExamples];
const first = screenExamples[0];
/** Start on something worth explaining. */
const startOf = (text: string) => Math.max(text.indexOf('"title"'), 0) + 1;

/** Edit a screen's JSON and see what the real renderer makes of it. Nothing leaves the page. */
export function Playground() {
  const interactive = useInteractive();
  const handlers = useAnnouncedActions();
  const editor = useRef<JsonEditorHandle>(null);
  const [example, setExample] = useState<Example>(first);
  const [draft, setDraft] = useState(() => ({ text: first.text, cursor: startOf(first.text) }));
  // Counts loads, so that a form starts empty after a reset.
  const [load, setLoad] = useState(0);

  const { screen, problems } = useMemo(() => checkDraft(draft.text), [draft.text]);
  const hint = useMemo(() => hintAt(draft.text, draft.cursor), [draft]);
  // While the JSON is half typed, the last screen that worked stays on display.
  const [shown, setShown] = useState(screen);
  if (screen && screen !== shown) setShown(screen);

  const open = (next: Example) => {
    setExample(next);
    setLoad(load + 1);
    editor.current?.replaceAll(next.text);
  };

  return (
    <main data-interactive={interactive} className="playground">
      <h1>Playground</h1>
      <p className="playground-intro">
        Edit the JSON and the screen changes as you type. The preview uses the same components as
        the app. Nothing you type is saved or sent.
      </p>

      <div className="playground-bar">
        <label>
          Start from
          <select
            value={example.name}
            onChange={(event) =>
              open(allExamples.find((item) => item.name === event.target.value) ?? first)
            }
          >
            <optgroup label="Screens">
              {screenExamples.map(({ name }) => (
                <option key={name}>{name}</option>
              ))}
            </optgroup>
            <optgroup label="Single components">
              {componentExamples.map(({ name }) => (
                <option key={name}>{name}</option>
              ))}
            </optgroup>
          </select>
        </label>
        <button
          type="button"
          className="sdui-button sdui-button-secondary"
          disabled={draft.text === example.text}
          onClick={() => open(example)}
        >
          Reset
        </button>
      </div>

      <div className="playground-panes">
        <section className="playground-json" aria-labelledby="playground-json">
          <h2 id="playground-json">JSON</h2>
          <JsonEditor
            ref={editor}
            initial={first.text}
            onChange={(text, cursor) => setDraft({ text, cursor })}
          />
          <Problems
            problems={problems}
            renders={screen !== undefined}
            select={({ from, to }) => editor.current?.select(from, to)}
          />
        </section>

        <section className="playground-preview" aria-labelledby="playground-preview">
          <h2 id="playground-preview">Preview</h2>
          <div data-testid="preview" data-stale={!screen}>
            {shown && (
              <Renderer key={load} registry={webRegistry} spec={shown.spec} handlers={handlers} />
            )}
          </div>
        </section>

        <Help hint={hint} edit={(change) => editor.current?.edit(change)} />
      </div>

      <PlaygroundGuide />
    </main>
  );
}

function Problems(props: {
  problems: Problem[];
  renders: boolean;
  select(problem: Problem): void;
}) {
  const { problems, renders, select } = props;
  const more = problems.length - MAX_PROBLEMS;
  return (
    <div className="playground-problems" data-ok={problems.length === 0}>
      <p role="status">
        {problems.length === 0
          ? 'Valid. The server could send this screen.'
          : renders
            ? 'The server would not send this. The preview shows what the app would do with it.'
            : 'The preview shows the last version that worked.'}
      </p>
      {problems.length > 0 && (
        <ul>
          {problems.slice(0, MAX_PROBLEMS).map((problem, index) => (
            <li key={index}>
              <button type="button" onClick={() => select(problem)}>
                Line {problem.line}
              </button>{' '}
              {problem.where && <code>{problem.where}</code>} {problem.message}
            </li>
          ))}
          {more > 0 && <li>And {more} more.</li>}
        </ul>
      )}
    </div>
  );
}

function Help({ hint, edit }: { hint: Hint; edit(change: Edit): void }) {
  const { path, doc, required, options, additions } = hint;
  return (
    <section className="playground-help" aria-labelledby="playground-help">
      <h2 id="playground-help">Help at the cursor</h2>
      <p>
        <code>{path.length > 0 ? path.join(' > ') : 'screen'}</code>
        {required && ' (required)'}
      </p>
      <p>{doc ?? 'The app does not know this name. Check the spelling, or remove it.'}</p>
      {options.length > 0 && (
        <div role="group" aria-label="Allowed values">
          <span>Change to</span>
          {options.map((option) => (
            <button
              key={option.label}
              type="button"
              aria-pressed={option.current}
              onClick={() => edit(option.edit)}
            >
              {option.label}
            </button>
          ))}
        </div>
      )}
      {additions.length > 0 && (
        <div role="group" aria-label="Optional properties">
          <span>Add</span>
          {additions.map((addition) => (
            <button
              key={addition.name}
              type="button"
              title={addition.doc}
              onClick={() => edit(addition.edit)}
            >
              {addition.name}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
