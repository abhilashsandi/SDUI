---
title: 'Phase 1: web render loop'
type: feature
ticket: ''
created: '2026-12-07'
status: built
baseline_revision: 'a11159841584b04fd1cdfa00bf35d39963f8ee92'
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

**Problem:** The contract and apps exist, but no screen is served or rendered.

**Approach:** Deliver Phase 1 (CAP-3 render loop, CAP-4 backend actions): `renderer-core`, `renderer-web`, `GET /v1/screens/:id` from template + KV, `POST /v1/actions/:endpointId`, SSR in Next.js with actions mapped to its router.

## Boundaries & Constraints

**Always:** INV-1..INV-19 as they apply, above all INV-3, INV-8, INV-9, INV-10, INV-11, INV-14, INV-16, INV-19. TypeScript strict, files under about 300 lines, tests alongside code.

**Never:** Phase 2+ work (flags/variants, downgrade logic, ETag/304, IndexedDB last-good cache, circuit breakers, LLM, Redis). No git push or commit. Never open `gemini_key.txt`.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| OKR-3 | KV edit | change copy or section order in the KV file, reload | New screen on next load, no restart or rebuild | Invalid KV content: log, serve the built-in default |
| CAP-3 | Screens | `GET /v1/screens/home` with a valid token | 200, passes `Screen.parse`, `Cache-Control: private, no-cache` | Unknown id 404; no or bad token 401 |
| CAP-3 | Bad backend data | empty offer title, off-CDN image, duplicate offer id | Screen still served; the bad offer is dropped or its image omitted | Logged |
| CAP-3 | Unknown node type | client renders a screen with an unknown type | Its `fallback` renders, else it is skipped; siblings render | Telemetry event |
| CAP-3 | Component throws | one node's component throws | Only that node is replaced; siblings render | Telemetry event |
| CAP-4 | Valid form | `profile.update` with valid fields | Mock profile service updated; `onSuccess` runs | No error expected |
| CAP-4 | Invalid form | missing required or too long field | 422 `{ fieldErrors: { <name>: message } }`, shown on the fields | `onError` runs |
| INV-11 | Unknown endpoint | `POST /v1/actions/nope` | 404, no upstream call | No error expected |
| INV-5 | Actions | each of the 8 action types dispatched | Mapped to a handler; `sequence` runs in order | Handler failure does not crash the screen |
| INV-14 | Tree only | a node referenced by two parents | `Screen.parse` rejects | zod error |
| CAP-3 | Rate limit | caller exceeds the limit | 429 | `/healthz`, `/readyz` exempt |

</intent-contract>

## Code Map

Phase 0 is committed. Reuse: `packages/sdui-schema/src/{screen,node,catalog,actions,graph,caps,validate-props}.ts`, `apps/bff/src/{app,env}.ts`, `apps/bff/src/templates/home.ts` and `offers-section.ts`, `packages/java-clients/src/index.ts`, `mocks/src/routes.ts`. Schema changes must stay additive except the tree-only rule below (nothing is released yet). pnpm is not installed: use `npx -y pnpm@12.26.0`. Docker Desktop is running. Use `npx ctx7@latest` for current library docs.

## Tasks & Acceptance

**Execution:**
- [x] `packages/sdui-schema` -- reject shared nodes; bound `TextField.maxLength` and `pattern` length; optional `callApi.formId`; `fieldErrors` response schema
- [x] `packages/renderer-core` -- tree walking, per-node validation, fallback/skip, `ActionHandlers` and dispatcher, per-`formId` value and error store, telemetry hooks; no DOM or react-dom imports, enforced by lint now
- [x] `packages/renderer-web` -- 8 components (plus OfferCardV2), registry, `<Renderer>` with recursive `<Node id>` and per-node ErrorBoundary, tokens as CSS variables; React Testing Library tests; accessible labels and errors
- [x] `apps/bff` -- `KvStore` interface with file adapter that picks up edits; JSON seed file; templates `home`, `offers`, `offerDetail`, `profile` with fixture snapshots; section loaders that validate Java responses with zod and sanitize items; screens and actions routes; middleware in order request ID, OTel (`@hono/otel`), secure headers, CORS, rate limit (`RateLimiter`, in-memory), auth (JWT verify, mock issuer); undici keep-alive pool
- [x] `apps/web` -- SSR fetch of screens, one route per route-enum value, actions mapped to the Next router, client refetch with TanStack Query, `X-SDUI-Schema` and `X-SDUI-Caps` sent; caps manifest generated at build from the registry
- [x] `e2e/` -- one Playwright flow: load home, navigate, submit the profile form
- [x] CI, Compose, Dockerfiles, `.env.example`, README, ADRs -- include publishing the web caps manifest as a CI artifact

**Acceptance Criteria:**
- OKR-3: WHEN KV copy or section order changes, the system shall show it on the next page load with no web redeploy.
- INV-16: The lint run shall fail on any DOM import in `renderer-core`.
- CAP-3: The server-rendered HTML shall contain the screen's text without client JavaScript.

## Implementation Notes

- Decisions and deviations are in `docs/adr/010` to `014`.
- `callApi.formId` already existed from Phase 0; only the other schema items were new.
- The Phase 0 test that accepted a shared node was inverted, per the tree-only rule.
- Not in the task list but needed for CAP-4: the mock profile service now persists updates, and clients were regenerated.
- Compose now publishes ports on loopback only, because it enables the dev token issuer.
- Verified locally: clients:check, lint, typecheck, test, build, Playwright (Edge channel), Compose up/KV edit/down. CI itself has not run.

## Plan Change Log

## Review Triage Log

### 2026-12-07 — Review pass (Opus 5.5 verification)
- `[medium]` `[patch]` rate limit bypass with invented tokens — key is now the verified user, else address.
- `[medium]` `[defer]` missing NODE_ENV enables the dev token issuer and public secret — fixed in Phase 2.
- `[low]` `[defer]` OTel has no exporter — Phase 3.

## Design Notes

Builder decisions (user delegated open questions); record as ADRs:
- Rate-limit key: hash of the bearer token when present, else client address. Runs before auth by design; abuse protection belongs at the gateway.
- Auth: HS256 JWT, secret from env; a dev-only `POST /v1/dev/token` mock issuer, disabled when `NODE_ENV=production` unless explicitly enabled for local Compose. The web app obtains a token server-side and keeps it in a cookie; the browser calls the BFF directly.
- Forms: `renderer-core` holds values per `formId`; `callApi` sends `payload` merged with that form's values; 422 field errors map back by field name.
- `track` goes to an analytics interface with a console adapter.
- Screens in the PoC: `home`, `offers`, `offerDetail`, `profile`.

## Verification

**Commands:**
- `npx -y pnpm@12.26.0 install`, then `clients:check`, `lint`, `typecheck`, `test`, `build` -- exit 0
- Playwright flow -- passes
- `docker compose -f infra/docker-compose.yml up --build -d --wait` -- healthy; home page renders; `down`
- Edit the KV file while running; reload shows the change

## Auto Run Result

Status: built

Verified by Opus 5.5: lint, typecheck, build, 256 tests, Playwright (Edge), Compose health and live KV edit. Unverified: GitHub CI.
