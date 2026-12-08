---
title: 'Phase 6: as-built architecture diagrams'
type: feature
ticket: ''
created: '2026-12-08'
status: built
baseline_revision: '164c27363578222ee137991b06c650dd9e46dbe7'
route: full
route_source: auto
risk: low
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
warnings: []
deferred: []
---

<intent-contract>

## Intent

**Problem:** There is no picture of the system as built.

**Approach:** Deliver Phase 6 (CAP-11) exactly as the "Phase 6" section of `delivery-phases.md` describes: three views in `docs/architecture/`, Mermaid sources rendered to SVG and PNG, one `.drawio` with all three as pages, a diagrams script run in CI, and README links.

## Boundaries & Constraints

**Always:** Read the packages, routes, middleware order, adapters, env config and Compose files before drawing. Draw what the code does, not what the plan says, and list every difference from the plan in `docs/architecture/README.md` (for example: what has no CDN or OTel collector actually deployed is marked as such; trace context not sent to the Java services; load balancer is HAProxy). One colour per layer, every arrow labelled with protocol or header, a legend on each view, about 15 nodes at most per view.

**Never:** Product code changes. No git push or commit. Never open `gemini_key.txt`. No global installs. Do not touch containers that are not this project's.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error Handling |
|---|---|---|---|
| Render | `npm run diagrams` | SVG and PNG for all three views, `.drawio` current | non-zero exit on any Mermaid error |
| Broken source | invalid `.mmd` | script fails | covered by a test or demonstrated check |
| drawio validity | the `.drawio` file | well-formed XML, 3 pages, unique ids, every edge has existing source and target and a label | checked automatically |
| CI | workflow | runs the diagrams script | fails on render error |

</intent-contract>

## Code Map

- `apps/bff/src` -- `app.ts` (middleware order), `routes/`, `adapters/`, `env.ts`, `state.ts`.
- `apps/web`, `packages/*` (`package.json` dependencies give the import arrows), `mocks/`, `infra/`.
- `.github/workflows/ci.yml`, root `package.json`, `README.md`.

## Tasks & Acceptance

- [x] Three `.mmd` sources with rendered SVG and PNG.
- [x] `diagrams.drawio` with three pages.
- [x] Root `diagrams` script, runnable as `npm run diagrams`, with the drawio check; CI step.
- [x] `docs/architecture/README.md` with the differences from the plan; README links the three PNGs.

**Acceptance:** all three views render without errors and match the code; the PNGs are legible (look at each one); the `.drawio` opens cleanly in draw.io or Lucidchart (check structure automatically; say so if it was not opened in either).

## Implementation Notes

- `scripts/diagrams/` renders with `@mermaid-js/mermaid-cli` 12.2.0 and builds `diagrams.drawio` from the same `.mmd` sources; `puppeteer` 25.19.0 downloads no browser. `fast-xml-parser` 5.12.1 backs the draw.io check.
- Differences from the plan are listed in `docs/architecture/README.md`.
- Verified locally on Windows with Edge. Not verified: the CI run on Linux, and opening the `.drawio` in draw.io or Lucidchart.


## Plan Change Log

## Review Triage Log

### 2026-12-08 — Review pass (Opus 5.5 verification)
- patch (fixed): pnpm dev never started the BFF on Windows (tsx watch under turbo); now node --watch --import tsx.
- patch (docs): two missing differences added; ADR 026 written for the diagram tooling.
- defer: env.test.ts startup test timed out once under parallel load; draw.io file not opened in draw.io or Lucidchart; CI never run.

## Design Notes

Use `@mermaid-js/mermaid-cli` as a pinned dev dependency; check its current usage with `npx ctx7@latest`. It needs a Chromium: prefer the installed Edge through a puppeteer config on this machine without hardcoding a path that breaks Linux CI. The sequence view has no node colours by default; colour participants by layer with `box` or theme settings.

## Verification

`npx -y pnpm@12.26.0 install`, `npm run diagrams`, then `clients:check`, `lint`, `typecheck`, `test`, `build` (all exit 0). View each PNG.

## Auto Run Result

Status: built

Phase 6 verified, with a whole-project check: default Compose stack healthy, 8/8 Playwright, no secrets tracked or in images. Unmet overall: OKR-1 (see docs/load-test.md).
