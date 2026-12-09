# ADR 027: JSON playground

Status: accepted

## Decision

- `/playground` edits a whole screen, not a single component, so ids, children, actions and
  fallbacks can be tried too. It runs in the browser only: nothing is saved, sent or read from the
  URL.
- The preview is the real renderer with the app's registry. Actions are announced, as in the gallery.
- The text is checked twice. The strict `Screen` gives the list of problems. The lenient
  `ScreenEnvelope` decides whether to render, so a screen the server would never send still shows
  what the app would do with it.
- Property names, allowed values and required fields are read from the contract with
  `z.toJSONSchema`. Only the explanations are written by hand, and their types cover every prop,
  action and component, so a new one does not compile until it is explained.
- The editor is CodeMirror 6. A plain text area has no suggestions, error marks or colours. Its JSON
  parser also reads half-typed text, which the hints need. Only this page loads it.

## Consequences

- Four more dependencies in `apps/web`.
- Zod words the contract problems. Only JSON typing mistakes have messages of our own.
- Work in the playground is lost on reload. Copy the JSON to keep it.
