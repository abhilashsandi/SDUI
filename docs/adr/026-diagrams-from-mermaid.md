# 026. Diagrams are rendered from Mermaid; the draw.io file is generated

## Status

Accepted.

## Context

Phase 6 needs three architecture views as Mermaid, SVG, PNG and one draw.io file, re-rendered in CI. Hand-drawing the draw.io file would let it drift from the Mermaid sources.

## Decision

The `.mmd` files in `docs/architecture/` are the only hand-written sources. `npm run diagrams` renders them with a pinned `@mermaid-js/mermaid-cli`, using an installed Edge or Chrome, then generates `diagrams.drawio` from the same sources and checks its structure.

## Consequences

- Edit the `.mmd` file, run the script and commit the outputs.
- CI fails on a render error or a stale `.drawio`. It does not detect a stale SVG or PNG, because those differ between operating systems.
- The draw.io layout is generated, so manual rearranging there is lost on the next run.
- The `.drawio` file has been checked structurally, not opened in draw.io or Lucidchart.
