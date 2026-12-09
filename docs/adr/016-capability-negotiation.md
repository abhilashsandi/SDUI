# ADR 016: Capability negotiation and `update_required`

Status: accepted (Phase 2). Superseded in part by ADR 029: screens now use json-render's format.

## Decision

- Each client build publishes its manifest as `apps/bff/caps/<hash>.json`
  (`pnpm --filter @sdui/web caps:publish`). The BFF resolves `X-SDUI-Caps` against these files,
  behind a `ManifestRegistry` interface. A test fails if the current catalog is not published.
- An unknown or missing hash gets the baseline, the v1 catalog, which is fixed in code.
- `downgrade(screen, manifest)` replaces an unsupported node with its fallback or drops it, and
  leaves out nodes nothing references. It requires an update when a critical node cannot be shown,
  including one inside a dropped node, when the root cannot be shown, or when the client's schema
  version is older than the screen's.
- `update_required` is HTTP 200 `{ schemaVersion, status: "update_required", screenId }` with
  `Cache-Control: no-store`. Its schema is `UpdateRequired` in `sdui-schema`.
- The profile form's field and save button are `critical`.

## Consequences

- A build whose manifest was not published is served v1 components. Publish before deploying, and
  keep old files while those builds are in use.
- The files ship inside the BFF image, so a new web build needs its manifest in the BFF image (or
  a mounted `CAPS_DIR`) first.
