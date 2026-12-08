---
title: 'Phase 5: mobile readiness'
type: feature
ticket: ''
created: '2026-12-08'
status: built
baseline_revision: '410af9922979d2bdb8938ade4465f4b5643e40c7'
route: full
route_source: auto
risk: medium
review: thorough
review_source: pinned
lenses_ran: [opus-verify]
review_loop_iteration: 0
followup_review_recommended: false
context:
  - _bmad-output/initiative-server-driven-ui-poc/initiative-server-driven-ui-poc.md
  - _bmad-output/initiative-server-driven-ui-poc/contract-and-api.md
  - _bmad-output/initiative-server-driven-ui-poc/delivery-phases.md
  - _bmad-output/initiative-server-driven-ui-poc/stack-and-standards.md
warnings: [multiple-goals]
deferred: []
---

<intent-contract>

## Intent

**Problem:** Nothing proves a second renderer could be added: there is no shared behaviour suite, no way to inspect what a screen was built from, and no guide.

**Approach:** Deliver Phase 5 (CAP-10): a component gallery page, a dev panel, a renderer contract suite in `packages/sdui-schema`, a lint rule keeping `renderer-core` free of DOM imports, and `docs/adding-a-renderer.md`.

## Boundaries & Constraints

**Always:** The invariants as they apply, above all INV-1 (one contract) and INV-2 (schema is platform-neutral). The contract suite is platform-neutral: no React, DOM or test-library imports in it; a renderer supplies a small adapter (render a screen, report what is visible, trigger an action). Cases derive their type list from the catalog, so a new catalog type without a case fails the suite. TypeScript strict, files under about 300 lines, tests alongside code.

**Never:** Mobile code or React Native/Expo dependencies. Phase 6 work. No git push or commit. Never open `gemini_key.txt`. Do not touch containers that are not this project's.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error Handling |
|---|---|---|---|
| Every catalog type | one valid fixture per type | renderer-web renders it | suite fails if a catalog type has no fixture |
| Unknown type, with fallback | node of an unknown type | fallback renders | telemetry event reported |
| Unknown type, no fallback | same, no fallback | node skipped, siblings render | no crash |
| Invalid props | known type, bad props | same fallback behaviour | no crash |
| Component throws | one node fails | the rest renders | error contained |
| Actions | each action in the closed set | adapter reports the action | unknown action ignored |
| Broken adapter | adapter that renders nothing | suite fails | proves the suite can fail |
| DOM import in renderer-core | `window`, `document`, `react-dom` | lint fails | covered by a test |
| Gallery | open the gallery page | every catalog type shown | works without the BFF |
| Dev panel | screen loaded in development | raw JSON, rev and source shown | absent in production builds unless explicitly enabled; never shows the token |

</intent-contract>

## Code Map

- `packages/sdui-schema/src` -- catalog, actions, node and screen contracts; the contract suite goes here, exported from its own subpath so runtime bundles do not include it.
- `packages/renderer-core/src` -- platform-neutral planning, actions, forms, telemetry; `lint.test.ts` already exists.
- `packages/renderer-web/src` -- the React renderer, its fixtures and tests.
- `apps/web` -- App Router pages; the gallery and dev panel go here.
- `e2e/` -- Playwright tests.

## Tasks & Acceptance

- [x] Contract suite in `packages/sdui-schema` and a `renderer-web` test that runs it.
- [x] Lint rule forbidding DOM globals and DOM packages in `renderer-core`, with a test.
- [x] Gallery page in `apps/web`.
- [x] Dev panel in `apps/web`.
- [x] `docs/adding-a-renderer.md`: plugging into `renderer-core`, running the contract suite, generating a caps manifest, mapping actions to Expo Router. README link and an ADR for the suite design.

**Acceptance:** the suite covers every catalog type, fallback and unknown-type handling and passes for `renderer-web`; `renderer-core` has zero DOM imports, enforced by lint; the guide's claims match the code's real exports.

## Implementation Notes

- Suite: `@sdui/schema/contract` (`packages/sdui-schema/src/contract/`), run by `packages/renderer-web/src/contract.test.tsx`. Design in ADR 025.
- The DOM-free lint rule existed already; it was widened (more globals, `globalThis.x`, relative imports of `renderer-web`, `/// <reference lib="dom" />`). The schema package now bans DOM globals and test libraries too.
- Dev panel: on under `next dev`; a production build needs `SDUI_DEV_PANEL=true`.
- `e2e` gained a `@sdui/schema` dev dependency and a second web server on port 3301 with the panel on.

## Plan Change Log

## Review Triage Log

### 2026-12-08 — Review pass (Opus 5.5 verification)
- patch (fixed): the renderer-core DOM lint ban missed many browser globals; banned list now comes from the globals package, with tests.
- patch (test): dev panel e2e also checks the server HTML does not contain the token.
- defer: lint misses an aliased globalThis and other DOM libraries; the suite does not reach renderer-web's error boundary.

## Design Notes

Check library APIs with `npx ctx7@latest` before using them. The guide may show Expo Router snippets; label them as not run.

## Verification

`npx -y pnpm@12.26.0 install`, then `clients:check`, `lint`, `typecheck`, `test`, `build` (all exit 0). Playwright with `PW_CHANNEL=msedge`, including a check that the gallery and dev panel work in the running app.

## Auto Run Result

Status: built

Phase 5 verified. Not run: anything on React Native, Expo or Hermes.
