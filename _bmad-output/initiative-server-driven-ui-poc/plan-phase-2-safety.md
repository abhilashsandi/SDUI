---
title: 'Phase 2: safety and reversibility'
type: feature
ticket: ''
created: '2026-12-07'
status: built
baseline_revision: 'f221fd4ce563807ab26bab68341d47c64cc1daa2'
route: full
route_source: auto
risk: high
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
warnings: [multiple-goals, oversized]
deferred: []
---

<intent-contract>

## Intent

**Problem:** Screens cannot be rolled out gradually or reversed, old clients are unprotected, and one failing backend or an offline BFF breaks the page.

**Approach:** Deliver Phase 2 (CAP-5 flags, CAP-6 downgrade, CAP-7 degradation): OpenFeature variants, server-side caps downgrade, ETag/304, cockatiel per section, IndexedDB last-good cache.

## Boundaries & Constraints

**Always:** INV-6, INV-7, INV-8, INV-9, INV-12, INV-13, INV-19 and the rest as they apply. TypeScript strict, files under about 300 lines, tests alongside code.

**Never:** Phase 3+ work (LLM, Redis adapters, k6, gallery, diagrams). No git push or commit. Never open `gemini_key.txt`.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| CAP-5 | Rollout | variant at 50% | A user ID always gets the same variant; about half of many IDs get it; back to 0% restores the old one with no restart | Provider error: default variant, logged |
| CAP-6 | Old caps | caps hash of a manifest without `OfferCardV2` | Offer nodes arrive as `OfferCard` v1 fallbacks; unused nodes pruned; passes `Screen.parse` | No error expected |
| INV-7 | Critical unsupported | critical node unsupported, no usable fallback | `update_required` response; web shows an update prompt | Not cached as last-good |
| CAP-6 | Unknown or missing hash | hash the BFF does not know | Served the baseline (v1-catalog) manifest | Logged |
| CAP-6 | Preview | `GET /v1/admin/preview/home?variant=b&caps=<hash>` | That variant, downgraded | 404 outside development |
| CAP-7 | ETag | repeat with `If-None-Match` | 304; different caps, user or variant yields a different ETag | No error expected |
| CAP-7 | One backend fails | `fail=1` injected on one mock service | Only its section degrades; screen is 200 | Breaker opens after repeated failures, then recovers |
| CAP-7 | Slow backend | latency above the section timeout | That section's fallback within the timeout | Logged |
| CAP-7 | BFF offline | BFF stopped, page reloaded or refetched | Web shows the last-good screen with a stale notice | No cached copy: error state with retry |
| INV-12 | User switch | different user on the same browser | Never shows the previous user's cached screen | No error expected |
| INV-14 | Production env | `NODE_ENV` unset or production | No dev token issuer, no default secret unless explicitly enabled | Startup fails naming the variable |

</intent-contract>

## Code Map

Phases 0-1 are committed. Reuse `apps/bff` (routes, loaders, KV, env, middleware), `packages/sdui-schema` (caps, screen), `packages/renderer-core` (fallback rules), `apps/web`, `e2e/`. Run `git log` and read the code first. pnpm: `npx -y pnpm@12.26.0`. Docker Desktop is running. Playwright: `PW_CHANNEL=msedge`. Use `npx ctx7@latest` for current docs (OpenFeature, cockatiel, TanStack Query persistence).

## Tasks & Acceptance

**Execution:**
- [x] `apps/bff` flags -- `FlagProvider` interface over OpenFeature with a JSON-file provider that picks up edits; sticky percentage by user ID; a second `home` variant with snapshots for every template x fixture x variant
- [x] `apps/bff` caps -- manifest registry behind an interface, loaded from published manifest files; pure `downgrade(screen, manifest)`; admin preview route; `caps` middleware after auth
- [x] `apps/bff` caching -- strong ETag over the downgraded payload, 304, `Vary: Authorization, X-SDUI-Caps, X-SDUI-Schema`
- [x] `apps/bff` resilience -- cockatiel timeout, breaker and fallback per section loader under `Promise.allSettled`; a dev-only way to pass `fail`/`lat` to a chosen mock service
- [x] `apps/web` -- TanStack Query persisted to IndexedDB, keyed by user and caps; offline and `update_required` states; SSR failure falls through to the client cache
- [x] `apps/bff/src/env.ts` -- dev defaults only when `NODE_ENV=development` or `test`
- [x] README, ADRs, `docs` demo steps for the four Phase 2 checks; e2e coverage for the offline case

**Acceptance Criteria:**
- CAP-5: WHEN the flag file changes to 50% and back, the BFF shall apply it on the next request.
- CAP-6: WHEN an older caps manifest requests home, the response shall carry v1 offer cards.
- CAP-7: IF one mock service fails, THEN only its section shall degrade.
- CAP-7: IF the BFF is offline, THEN the web app shall show the last-good screen.

## Implementation Notes

- Decisions and deviations: ADRs 015-018. Demo steps: `docs/demo-phase-2.md`.
- Added beyond the task list: `UpdateRequired` schema in `sdui-schema`; profile field and save button marked `critical`; `?user=`/`?segment=` on the dev issuer (development only); token cookie now lives 24 h.
- Compose runs the BFF with `NODE_ENV=development`, so dev tools are on there (loopback only).

## Plan Change Log

## Review Triage Log

### 2026-12-07 — Review pass (Opus 5.5 verification)
- `[low]` `[defer]` a degraded screen replaces the last-good copy — needs a degraded marker in the contract (ADR 018).
- `[low]` `[defer]` caps manifest publishing is manual; CI only uploads it and a test guards it.
- `[low]` `[reject]` dev-only fault injection trips the shared breaker — intended for the demo.

## Design Notes

Builder decisions (record as ADRs):
- The BFF resolves `X-SDUI-Caps` against manifest files published per client build; unknown or missing hash gets the baseline manifest.
- `update_required` is HTTP 200 `{ schemaVersion, status: "update_required", screenId }`, `Cache-Control: no-store`.
- Segments: `new` and `returning` (JWT claim, default `returning`). Locale: `en` only, carried in the cache key for later.
- Breaker state is per instance, by design.

## Verification

**Commands:**
- `npx -y pnpm@12.26.0 install`, `clients:check`, `lint`, `typecheck`, `test`, `build` -- exit 0
- Playwright -- passes including offline
- Compose up; demonstrate the four acceptance criteria with curl or Playwright; `down`

## Auto Run Result

Status: built

Verified by Opus 5.5 with no code changes: all checks, 311 tests, Playwright 5/5, the four acceptance demos on Compose and production env hardening. Unverified: GitHub CI, behaviour under load.
