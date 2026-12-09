# ADR 029: Screens use json-render's JSON format

Status: accepted. Replaces the element format of ADR 002, 005 and 010, the actions of ADR 008, the
forms of ADR 012, the fallbacks in ADR 016, and the conversion in ADR 028.

## Decision

- A screen is `{ schemaVersion, screenId, rev, source, presentation, maxAgeSec, spec }`. `spec` is
  a json-render spec, unchanged: `root`, `elements` and `state`. `SCHEMA_VERSION` is now 2.
- An element is `{ type, props, children, on }`. Its name in `elements` is its id, so there is no
  `id` field. `fallback` and `critical` are gone. json-render's `visible`, `repeat` and `watch`
  are not allowed.
- An action is json-render's binding: `{ "action": name, "params": {...} }`. The seven names are
  `navigate`, `openUrl`, `track`, `reload`, `toast`, `dismiss` and `callApi`. An event may hold a
  list of up to four instead of `sequence`. `onSuccess` and `onError` hold one action each, and a
  basic action may itself have an `onSuccess`, so two steps can follow a call. `callApi` must have
  `onError`. json-render's built-in actions (`setState` and others) and `confirm` are not allowed.
- Forms use json-render's `state`. A text field's `value` is `{ "$bindState": "/form/field" }`,
  and `callApi` sends `{ "$state": "/form/field" }` in its `body`. Field errors from the backend go
  to `/formErrors/<formId>/<field>`. These two expressions are the only ones allowed: in a text
  field's `value` and in `callApi.body`. State paths are plain names only, never prototype keys.
- Clients still check what they receive. `sanitizeSpec` in `renderer-core` walks the tree once from
  the root, leaves out unknown types, invalid props and invalid actions, and stops loops. The web
  renderer then hands the result to json-render unchanged.
- An element the client does not know is left out, with everything inside it. The BFF does the
  same for a client whose manifest lacks a type (ADR 016). The baseline manifest is the full
  catalog of version 2. A client built for version 1 is asked to update.

## Why

- One format with Vercel's tools: any json-render renderer can draw the spec, including
  `@json-render/react-native` for a future app, and json-render's state replaces our form store.
- The project has no installed clients, so there is no older format to keep.

## Consequences

- No fallbacks: a new component cannot stand in for itself on older clients. A server that wants
  that must pick the component per client from its caps manifest.
- `planScreen`, `createFormStore` and `createDispatcher` are replaced by `sanitizeSpec` and
  `createActionHandlers`.
- The contract suite was rewritten for the new format: 9 type cases, 6 robustness cases and 14
  action and form cases.
