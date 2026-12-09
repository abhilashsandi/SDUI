# ADR 028: json-render draws the web screens

Status: accepted. Replaces the hand-written tree rendering of ADR 014. The conversion (`toSpec`) is gone since ADR 029: screens now arrive in json-render's format, and `sanitizeSpec` checks them.

## Decision

- `renderer-web` uses Vercel's `@json-render/react` to draw the element tree and deliver events.
  Our `<Renderer>` wraps it and keeps its props, so `apps/web` did not change.
- The screen JSON stays ours. `planScreen` still checks each node, picks fallbacks and stops loops.
  `toSpec` turns the result into a json-render spec.
- `toSpec` copies type, props, children and events only. json-render's own fields (`visible`,
  `repeat`, `watch`), `$state` expressions and built-in actions cannot be reached from a screen.
- Every event maps to one json-render action that names the node. The wrapper looks up the action
  and runs it with our dispatcher, so json-render never evaluates action values.
- The wrapper component adds what json-render does not have: a fallback per node, telemetry, and
  containment of a failing render function during server rendering.
- Forms stay in our store. It keeps what the user typed when a new screen arrives.

## Consequences

- json-render is at 0.x, so the version is pinned. Only `Renderer.tsx`, `Node.tsx`, `spec.ts` and
  `context.ts` import it.
- Each page loads about 11 kB more compressed JavaScript (home: 235 kB before, 246 kB after).
- json-render's streaming, data binding, show/hide rules, repeated lists and shadcn/ui components
  are not used. Each would first need a place in our contract.
