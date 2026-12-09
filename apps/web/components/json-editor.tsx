'use client';

import type { CompletionContext, CompletionResult } from '@codemirror/autocomplete';
import { json, jsonLanguage } from '@codemirror/lang-json';
import { linter } from '@codemirror/lint';
import { basicSetup, EditorView } from 'codemirror';
import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import { checkDraft } from '../lib/playground/check';
import { suggestAt, type Edit } from '../lib/playground/hints';

export interface JsonEditorHandle {
  /** Replaces part of the text. It can be undone like any typing. */
  edit(edit: Edit): void;
  select(from: number, to: number): void;
  replaceAll(text: string): void;
}

interface Props {
  ref: Ref<JsonEditorHandle>;
  initial: string;
  onChange(text: string, cursor: number): void;
}

function complete({ state, pos, explicit }: CompletionContext): CompletionResult | null {
  const found = suggestAt(state.doc.toString(), pos);
  // While typing, suggest inside quotes only; Ctrl+Space works anywhere.
  if (!found || found.items.length === 0 || (!explicit && state.sliceDoc(found.from - 1, found.from) !== '"')) {
    return null;
  }
  return {
    from: found.from,
    to: found.to,
    // On a finished value, show the alternatives instead of only that value.
    filter: !(explicit && found.items.some(({ label }) => label === state.sliceDoc(found.from, found.to))),
    options: found.items.map(({ label, info, detail, edit }) => ({
      label,
      ...(info && { info }),
      ...(detail && { detail }),
      // More may have been typed since, and that moves the end.
      apply: (view, _, from, to) => {
        const start = edit.from + (from - found.from);
        const end = edit.to + (to - found.to);
        view.dispatch({
          changes: { from: start, to: end, insert: edit.insert },
          selection: { anchor: start + edit.insert.length },
          userEvent: 'input.complete',
        });
      },
    })),
  };
}

const diagnostics = linter(
  (view) =>
    checkDraft(view.state.doc.toString()).problems.map(({ from, to, message }) => ({
      from,
      to,
      message,
      severity: 'error',
    })),
  { delay: 300 },
);

export function JsonEditor({ ref, initial, onChange }: Props) {
  const parent = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView>(undefined);
  const latest = useRef({ initial, onChange });
  useEffect(() => {
    latest.current = { initial, onChange };
  });

  useEffect(() => {
    if (!parent.current) return;
    const editor = new EditorView({
      parent: parent.current,
      doc: latest.current.initial,
      extensions: [
        basicSetup,
        json(),
        jsonLanguage.data.of({ autocomplete: complete }),
        diagnostics,
        EditorView.lineWrapping,
        EditorView.contentAttributes.of({ 'aria-label': 'Screen JSON' }),
        EditorView.updateListener.of(({ docChanged, selectionSet, state }) => {
          if (docChanged || selectionSet) {
            latest.current.onChange(state.doc.toString(), state.selection.main.head);
          }
        }),
      ],
    });
    view.current = editor;
    return () => editor.destroy();
  }, []);

  useImperativeHandle(ref, () => ({
    edit: ({ from, to, insert }) => {
      // Inside the new value, so that the help stays on it.
      const anchor = from + Math.max(insert.length - 1, 0);
      view.current?.dispatch({ changes: { from, to, insert }, selection: { anchor } });
    },
    select: (from, to) => {
      view.current?.dispatch({ selection: { anchor: from, head: to }, scrollIntoView: true });
      view.current?.focus();
    },
    replaceAll: (text) => {
      const to = view.current?.state.doc.length;
      view.current?.dispatch({
        changes: { from: 0, to, insert: text },
        selection: { anchor: 0 },
        scrollIntoView: true,
      });
    },
  }));

  return <div ref={parent} className="json-editor" />;
}
