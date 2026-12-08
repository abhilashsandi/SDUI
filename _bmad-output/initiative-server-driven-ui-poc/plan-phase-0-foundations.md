---
title: 'Phase 0: SDUI foundations'
type: feature
ticket: ''
created: '2026-12-07'
status: built
baseline_revision: 'a915b9789d2b034f111fe97055f519879f72c51c'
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
warnings: [multiple-goals, oversized]
deferred: []
---

<intent-contract>

## Intent

**Problem:** The repo holds only a spec. Nothing runs, and no contract exists for later phases to build on.

**Approach:** Deliver Phase 0 only (CAP-1 contract, CAP-2 runnable foundation): pnpm/Turborepo monorepo, `packages/sdui-schema`, OpenAPI specs, generated clients, mock Java app, minimal BFF and web apps, Docker Compose and CI.

## Boundaries & Constraints

**Always:** The initiative's INV-1..INV-19 where Phase 0 touches them, above all INV-1, INV-2, INV-3, INV-5, INV-10, INV-11, INV-13, INV-14, INV-18, INV-19. TypeScript strict. One version each of hono, zod, typescript across the workspace. Files under about 300 lines. Tests alongside code. Secrets in env vars only.

**Never:** Phase 1+ work (renderer packages, `/v1/screens/:id`, actions endpoint, flags, downgrade logic, Redis adapters, LLM). No global installs. No git push, no commit.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| CAP-1 | Home template | `buildTemplate` with each fixture | Passes `Screen.parse`; matches snapshot | No error expected |
| INV-5 | Closed actions | unknown action type; `sequence` of 5; nested `sequence`; `callApi` inside `onSuccess` | Rejected | zod error |
| INV-5 | URL allowlist | `openUrl` to a host off the allowlist, or non-https | Rejected | zod error |
| INV-14 | Bad graph | missing root, dangling child or fallback id, key differing from node id, cycle | `Screen.parse` rejects | zod error |
| INV-18 | Raw style | prop holding a pixel value or hex color, or an unknown prop | `validateProps` rejects | zod error |
| INV-2 | Image host | image URL off the CDN allowlist | Rejected | zod error |
| CAP-1 | Caps manifest | same component list in any order | Same hash; a changed list changes the hash | No error expected |
| CAP-2 | Mock injection | `?fail=1` ; `?lat=200` | 5xx ; response delayed at least 200 ms | Invalid `lat` returns 400; cap at 10000 |
| CAP-2 | BFF probes | `GET /healthz`, `GET /readyz` | 200 JSON | No error expected |
| INV-14 | Bad env | invalid BFF env var | Process exits at startup naming the variable | Non-zero exit |

</intent-contract>

## Code Map

Greenfield. Repo root holds `prompt.txt` (source, do not edit), `_bmad/`, `_bmad-output/` (do not edit, except this plan's Implementation Notes), `.gitignore`, `.gitattributes`.

Environment: Windows 11, Git Bash and PowerShell, Node 26 local, npm 11. pnpm is not installed: run it as `npx -y pnpm@<pinned>`. Docker Desktop was just started and may still be booting. Git Bash `grep` has crashed here; prefer the Grep tool. Use `npx ctx7@latest library|docs` for current library docs.

## Tasks & Acceptance

**Execution:**
- [x] root `package.json`, `pnpm-workspace.yaml`, `turbo.json`, `tsconfig.base.json`, ESLint config -- workspace with `dev`, `build`, `lint`, `typecheck`, `test`; `packageManager` pinned; shared versions via pnpm catalog
- [x] `packages/sdui-schema` -- tokens, actions, catalog, `Node`, `Screen`, `ScreenEnvelope`, `SCHEMA_VERSION`, `validateProps`, caps-manifest generator (separate Node entry point); tests for matrix rows
- [x] `mocks/openapi/{offers,profile}-service.yaml`, `mocks/` Hono app with `?lat=`/`?fail=`, a Prism script -- stand-ins for Java
- [x] `packages/java-clients` -- openapi-typescript output (committed) plus typed openapi-fetch factories; a script that fails on drift
- [x] `apps/bff` -- Hono on `@hono/node-server`, zod-validated env, request ID, pino, `/healthz`, `/readyz`, pure `buildTemplate` for `home` taking fixture input, snapshot tests via `Screen.parse`
- [x] `apps/web` -- Next.js App Router placeholder page showing BFF health, server-side
- [x] `infra/docker-compose.yml`, Dockerfiles, `.dockerignore`, `.env.example` -- bff, mocks, redis, web
- [x] `.github/workflows/ci.yml` -- lint, typecheck, test (incl. snapshots), client drift, Docker builds
- [x] `README.md`, `docs/adr/` -- run commands, Mermaid overview, add-a-component checklist, one ADR per decision below

**Acceptance Criteria:**
- CAP-2: WHEN `pnpm dev` runs from a clean install, the system shall serve web on 3000, BFF on 4000 and mocks on 4010.
- CAP-2: WHEN the CI commands run locally, each shall exit 0.
- CAP-2: WHEN `docker compose up` runs, the bff, mocks, redis and web containers shall become healthy.
- INV-1: The BFF shall obtain screen types only from `packages/sdui-schema`.

## Implementation Notes

2026-12-07. All execution tasks are implemented; nothing is committed or pushed.

Verified locally from a clean install: `install --frozen-lockfile`, `clients:check`, `lint`, `typecheck`, `test` (111 tests, `CI=true`) and `build` exit 0; `pnpm dev` serves 3000, 4000 and 4010 with the expected statuses; `docker compose up --build -d --wait` brings all four services to healthy, then `down`. The GitHub Actions workflow has not run (no push).

Choices made where the plan was silent:
- Internal packages compile to `dist/` with `tsc`; apps depend on them through Turborepo `^build`.
- `callApi.onSuccess` and `onError` are lists of 1 to 4 basic actions (ADR 008).
- `ScreenEnvelope` also accepts unknown `source` and `presentation` strings (ADR 004).
- `validateProps` returns a safe-parse result and does not throw.
- Next standalone output is enabled only in the Docker build (`NEXT_OUTPUT=standalone`).
- `agentRules` and `experimental.agentUpgrade` are off, so `next dev` does not write `AGENTS.md`.
- Versions less than a day old (hono 4.13.24, next 16.5.1, typescript-eslint 8.75.0) were passed over.

## Plan Change Log

## Review Triage Log

### 2026-12-07 — Review pass (Opus 5.5 verification)
- `[medium]` `[patch]` `__proto__` keys skipped validation in `Screen`/`Node` — fixed with `proto-key.ts` and 4 tests.
- `[medium]` `[defer]` shared child nodes allow exponential expansion — Phase 1 makes `Screen` tree-only.
- `[low]` `[defer]` TextField `pattern` is a JS regex, ReDoS-prone, `maxLength` unbounded — Phase 1 bounds and records it.
- `[medium]` `[defer]` bad backend strings or image hosts would fail the whole screen — Phase 1 sanitizes offers.

## Design Notes

Record each as an ADR:
- Versions: typescript 5.9.3 (openapi-typescript needs ^5; typescript-eslint rejects 7). hono 4.13.x, not 5.0.0 (released 2026-12-08, untested). Others latest stable. Docker base image: current Node LTS.
- Node `fallback` is an element id; the spec stays flat. Fallback targets need not be listed in any `children`.
- OfferCard v1 is type `OfferCard`; v2 is type `OfferCardV2`. A node has no version field.
- `Screen` is strict (graph integrity and per-type props) for server output. `ScreenEnvelope` is lenient so clients can handle unknown types.
- Screen fields: `schemaVersion` integer; `rev` string; `source` = `template | llm | fallback`; `presentation` = `screen | modal | sheet`.
- Node events are intent names (`press`, `submit`), never DOM events.
- Placeholder values, all additive later: routes `home, offers, offerDetail, profile`; endpoints `offers.claim, profile.update`; CDN host `cdn.example.com`; openUrl host `www.example.com`.
- Basic actions: `navigate, openUrl, track, reload, toast, dismiss`.
- Not in Phase 0, state as deviations in the README: renderer packages (Phase 1); web caps-manifest publishing in CI (needs the web registry, Phase 1); Redis runs in Compose only and nothing uses it until Phase 4.

## Verification

**Commands:**
- `npx -y pnpm@<pinned> install --frozen-lockfile` -- exit 0
- `npx -y pnpm@<pinned> lint && ... typecheck && ... test && ... build` -- exit 0
- `npx -y pnpm@<pinned> dev`, then curl 3000, 4000/healthz, 4010 offers with and without `?fail=1` -- expected statuses; stop the processes afterwards
- `docker compose -f infra/docker-compose.yml up --build -d --wait`, then `down` -- all healthy; report if the daemon is unavailable

## Auto Run Result

Status: built

Phase 0 foundations implemented and independently verified by Opus 5.5: install, client drift, lint, typecheck, 115 tests, build, `pnpm dev` probes and Docker Compose health all passed.
Unverified: GitHub Actions run (nothing pushed), Prism profile script, `pnpm dev` from a fresh clone.
