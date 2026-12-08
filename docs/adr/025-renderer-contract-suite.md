# ADR 025: Renderer contract suite, gallery and developer panel

Status: accepted (Phase 5)

## Decision

- The suite is `@sdui/schema/contract`, a separate entry point that the main one does not export,
  so apps do not bundle it.
- It is data plus plain async functions, with its own assertions. It imports no test runner, UI
  library or DOM, so Vitest, Jest or a device runner can drive it.
- A renderer supplies a `RendererAdapter`. Controls are found by their user-facing label, never by
  node id, so a renderer needs no test hooks and its accessible names are checked too.
- Component and action types are read from the contract. A type without a fixture fails the suite,
  and also fails to compile.
- The suite asserts the telemetry names `node_unsupported`, `node_invalid`, `node_error` and
  `action_invalid`. They are therefore part of the contract, although their type lives in
  `renderer-core`.
- The gallery (`/gallery`) has its own sample props rather than importing the suite's fixtures,
  which keeps the suite out of the bundle. It is available in every build: it holds no data.
- The developer panel shows under a screen under `next dev`. In a production build it needs
  `SDUI_DEV_PANEL=true`, read on the server per request, so one build runs anywhere. Its code is
  loaded only when shown. It is given the screen only, never the token.

## Consequences

- The suite checks behaviour, not looks: layout, tokens and styling are each renderer's own tests.
- `renderer-web`'s run is in jsdom. Server rendering is covered by its own tests, not by the suite.
- Anyone who can set the web server's environment can turn the panel on. It shows only what that
  user's browser already receives.
