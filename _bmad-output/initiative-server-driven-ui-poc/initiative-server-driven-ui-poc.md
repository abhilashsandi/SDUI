---
type: initiative
title: "Server-driven UI PoC, web first"
okrs: [OKR-1, OKR-2, OKR-3]
sources: [prompt.txt]
companions:
  - _bmad-output/initiative-server-driven-ui-poc/contract-and-api.md
  - _bmad-output/initiative-server-driven-ui-poc/delivery-phases.md
  - _bmad-output/initiative-server-driven-ui-poc/stack-and-standards.md
risk: high
---

# Server-driven UI PoC, web first

## Description

A Hono BFF composes screens as JSON from typed templates, KV content, feature flags and backend data. A Next.js web app renders them as the first of several planned renderers. The PoC works as a demo now, and its architecture scales to hundreds of thousands of users without a rewrite.

## Outcome

Product teams change web screens on the next request and roll them back instantly, without redeploying the web app.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Children |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-1 | p95 latency of `GET /v1/screens/:id` | None (new) | < 150 ms at 1,000 RPS | Not set | Not set | k6 against 2+ BFF replicas behind a load balancer, mocks at 80 ms | Phase 4 |
| OKR-2 | Response time of `/generated` when the model times out | None (new) | ≤ 2.6 s, template returned | Not set | Not set | Forced-timeout test; fallback rate and p95 in metrics | Phase 3 |
| OKR-3 | Delay before a KV copy or section-order change is visible | None (new) | Next page load, no web redeploy | Not set | Not set | Change KV, reload the home screen | Phase 1 |

## Capabilities

| ID | Capability / Workstream | Owning Children | OKRs Moved |
| --- | --- | --- | --- |
| CAP-1 | Platform-neutral contract: one zod package defines screens, nodes, components, actions and the caps manifest | Phase 0 | OKR-3 |
| CAP-2 | Runnable foundation: monorepo, mocked Java services, generated clients, Docker Compose and CI | Phase 0 | OKR-1 |
| CAP-3 | Web render loop: the BFF composes the home screen; Next.js renders it with SSR and maps actions to its router | Phase 1 | OKR-3 |
| CAP-4 | Backend actions: forms and buttons reach Java only through allowlisted BFF endpoints, with errors keyed by field | Phase not stated in source | — |
| CAP-5 | Reversible rollout: flags assign sticky percentage variants by user ID | Phase 2 | — |
| CAP-6 | Old-client safety: the BFF downgrades each screen to what the client declares it can render | Phase 2 | — |
| CAP-7 | Graceful degradation: section isolation, ETag revalidation and an offline last-good screen | Phase 2 | — |
| CAP-8 | LLM-composed screens: the model picks typed sections, with validation, caching and template fallback | Phase 3 | OKR-2 |
| CAP-9 | Scale readiness: Redis adapters, graceful shutdown, pool tuning, load proof and scaling guide | Phase 4 | OKR-1 |
| CAP-10 | Renderer readiness: component gallery, dev panel, renderer contract suite and React Native guide | Phase 5 | — |
| CAP-11 | As-built architecture diagrams: three views generated from the code and re-rendered in CI | Phase 6 | — |

## Invariants

- **INV-1 — One contract:** The BFF and every client shall import the screen contract only from `packages/sdui-schema`.
- **INV-2 — Platform-neutral:** The schema shall contain no HTML tags, CSS, class names, DOM events or pixel values.
- **INV-3 — No logic in JSON:** Screen JSON shall contain only resolved values, with no expressions, conditionals, state bindings or computed values.
- **INV-4 — Visibility by presence:** The BFF shall express visibility only by including or omitting a node.
- **INV-5 — Closed actions:** The contract shall accept only the eight listed action types, without recursion or a custom escape hatch.
- **INV-6 — Negotiated rendering:** The BFF shall downgrade every screen response to the client's declared schema version and capabilities.
- **INV-7 — Critical node unsupported:** IF a critical node is unsupported and has no usable fallback, THEN the BFF shall return `update_required`.
- **INV-8 — Stateless BFF:** The BFF shall hold no in-process session, cache or flag state that instances must share.
- **INV-9 — Swappable infrastructure:** The BFF shall access shared state only through `KvStore`, `CacheStore`, `FlagProvider`, `LlmProvider` and `RateLimiter`.
- **INV-10 — Separate BFF:** The BFF shall deploy as its own service, independent of the Next.js app.
- **INV-11 — No direct Java calls:** Clients shall reach Java services only through the BFF.
- **INV-12 — Private responses:** The BFF shall never place per-user responses in a shared cache.
- **INV-13 — Additive change:** Schema changes within a `schemaVersion` shall be additive.
- **INV-14 — Validated boundaries:** The BFF shall validate Java responses, LLM output, action payloads, KV content and environment variables with zod.
- **INV-15 — Invalid model output:** IF model output fails validation, THEN the BFF shall return the template screen with `source: "fallback"`.
- **INV-16 — DOM-free core:** `packages/renderer-core` shall contain zero DOM imports, enforced by a lint rule.
- **INV-17 — Phase gate:** The builder shall verify and commit each phase before starting the next, without waiting for approval.
- **INV-18 — Token styling:** Component style props shall accept only design-token enum values.
- **INV-19 — Growing enums:** The endpoint and route enums shall never lose or rename a value.

## Done when

- Every phase check in [delivery-phases.md](delivery-phases.md) passes under independent verification.
- A KV copy or section-order change appears on the next page load with no web redeploy (OKR-3).
- The four Phase 2 demonstrations pass: variant flip, old-caps downgrade, single-section failure, and offline last-good screen (INV-6).
- A forced model timeout returns the template within 2.6 s, and no invalid model output reaches a client (OKR-2, INV-15).
- k6 against 2+ BFF replicas holds p95 < 150 ms at 1,000 RPS with mocks at 80 ms (OKR-1).
- `renderer-web` passes the renderer contract suite, and the lint rule finds no DOM import in `renderer-core` (INV-16).

## Boundaries

- Non-goal: iOS and Android clients.
- Non-goal: real Java services.
- Non-goal: a production CMS; KV plus a JSON seed file is enough.
- Non-goal: payments.
- Non-goal: multi-region deployment.
- Non-goal: a maker-checker publishing workflow.
- Each non-goal above keeps a clear extension point in the design.
- Touch point: `offers-service` and `profile-service` — OpenAPI 3.1 contracts served by mocks; owner: Phase 0.

## References

- source — prompt.txt
- companion — [contract-and-api.md](contract-and-api.md): screen shape, actions, catalog, negotiation, endpoints, caching
- companion — [delivery-phases.md](delivery-phases.md): phase scope and acceptance checks
- companion — [stack-and-standards.md](stack-and-standards.md): repo tree, stack, testing, CI and engineering standards

## Notes

- Decision: 2026-12-07 — User: implement all phases without approvals, in an automatic loop. Replaces the phase gate (INV-17). Per phase: plan, build, Opus 5.5 verification, fix, local commit, next phase. No push. Open product questions are decided by the builder and recorded as assumptions.
- Decision: 2026-12-07 — The BFF targets Node containers (Kubernetes or ECS style), not Cloudflare Workers. Source: user.
- Decision: 2026-12-07 — Google Gemini is the real LLM provider, beside the mock provider. Source: user.
- Decision: 2026-12-07 — Phase 4 adds a Redis-backed flag provider, so all replicas see the same flag state. Resolves rule 6 against the Phase 4 list. Source: user.
- Decision: 2026-12-07 — The generated-screen cache key is screenId + segment + locale + catalog rev + prompt rev. Extends the `/generated` key in the source. Source: user.
- Decision: 2026-12-07 — Per-user screens send `Vary: Authorization, X-SDUI-Caps, X-SDUI-Schema`. Extends rule 9. Source: user.
- Assumption: The PoC uses a generic JWT verifier with the local mock issuer, so a real identity provider needs only configuration.
- Assumption: The `track` action goes through a client analytics interface with a logging adapter, so the PoC needs no analytics SDK.
- Assumption: `navigate`, `openUrl`, `track`, `reload`, `toast` and `dismiss` are the basic actions allowed in `sequence`, `onSuccess` and `onError`.
- Assumption: `/healthz` and `/readyz` skip rate limiting and authentication, so load-balancer probes work.
- Assumption: LLM prompts contain segment-level input only, because generated screens are cached per segment.
- Assumption: `POST /v1/actions/:endpointId` is built in Phase 1, because the source lists the endpoint without a phase.
- Open question: What identifies a caller for rate limiting? The limiter runs before auth, and SSR calls all arrive from the Next.js servers, so an IP key would throttle all users together. Owner: architecture.
- Open question: How does the BFF resolve an `X-SDUI-Caps` hash to a manifest, and what does it serve for an unknown or missing hash? Owner: architecture.
- Open question: How does the contract represent OfferCard v1 and v2, given that a node has a `type` but no version field? Owner: architecture.
- Open question: What is the `update_required` response shape, and what does the web app show for it? Owner: product and architecture.
- Open question: How does `callApi` collect the values of a form's TextFields, and how do field errors return to them? Owner: architecture.
- Open question: Which segments and locales does the PoC use, and which screens besides home? Owner: product.
- Open question: Which eight section types can the model choose from? Owner: product.
- Open question: What are the SLO targets for availability and fallback rate? The source names them without values. Owner: product.
- Open question: On which hardware does the 1,000 RPS test count as passed? Owner: user.
