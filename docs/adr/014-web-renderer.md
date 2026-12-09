# ADR 014: Web renderer, and Phase 1 deviations

Status: accepted (Phase 1). ADR 028 replaces the tree rendering with json-render; the rest holds.

## Decision

- Registry entries are hook-free render functions. `<Node>` calls them inside `try`, so one
  failing node is contained during server rendering, where error boundaries do not run. An error
  boundary per node still catches errors from elements they return, in the browser only.
  Per-node `Suspense` was not used: large boundaries can be streamed hidden until a script runs,
  which would break reading the page without JavaScript.
- Styling is one plain stylesheet with `sdui-` class names and token CSS variables, not Tailwind
  or CSS modules: the package is also imported by Node to generate the caps manifest.
  Update (2026-12-08): this still holds for `renderer-web`. `apps/web` now uses Tailwind in
  `globals.css` for the page shell and to theme the `sdui-` classes.
- OpenTelemetry is instrumented with `@hono/otel` but no SDK or exporter is configured, so spans
  and metrics are discarded until one is added.
- The BFF accepts `X-SDUI-Schema` and `X-SDUI-Caps` but does not act on them until Phase 2. CI
  publishes the web caps manifest as an artifact.
