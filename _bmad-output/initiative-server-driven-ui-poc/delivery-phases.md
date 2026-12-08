# Delivery phases

Build order for [the initiative](initiative-server-driven-ui-poc.md). After each phase, stop, summarize what was built, show how to run it, list deviations, and wait for the user's go-ahead.

Before Phase 0, the user approves the repo tree in [stack-and-standards.md](stack-and-standards.md).

## Phase 0: Foundations (CAP-1, CAP-2)

Scope: monorepo, schema package, OpenAPI specs, generated clients, mock Java app, Docker Compose (bff + mocks + redis + web).

- [ ] `pnpm dev` starts everything.
- [ ] CI is green, with snapshot tests validating at least one template.

## Phase 1: Render loop, web (CAP-3, CAP-4)

Scope: `renderer-core`, `renderer-web`, actions mapped to the Next.js router, a home screen from template + KV, SSR. The actions endpoint is assumed to land here.

- [ ] Changed copy or section order in KV shows on the next page load with no web redeploy.

## Phase 2: Safety and reversibility (CAP-5, CAP-6, CAP-7)

Scope: variant flags with sticky percentage rollout by user ID, caps negotiation, server downgrade and fallbacks, last-good cache, ETag 304s, cockatiel per section.

- [ ] A variant flips to 50% and back.
- [ ] A request with an older caps manifest gets the v1 OfferCard fallback.
- [ ] `?fail=1` on one mock service degrades only its section.
- [ ] With the BFF offline, the web app shows the last-good screen.

## Phase 3: LLM screens (CAP-8)

Scope: the `/generated` route, the mock and Gemini providers, the section union, allowlist enforcement, KV cache, fallback metrics.

- [ ] A forced timeout returns the template in ≤ 2.6 s.
- [ ] Invalid model output never reaches a client.
- [ ] Fallback rate and p95 show in the metrics.

## Phase 4: Scale readiness (CAP-9)

Scope: Redis adapters for KV, cache, rate limiting and flags; graceful shutdown; connection-pool tuning; a k6 script for the screens endpoint.

- [ ] k6 against 2+ BFF replicas behind a load balancer holds p95 < 150 ms at 1,000 RPS with mocks at 80 ms latency.
- [ ] A write-up names the observed bottleneck and how to scale past it.
- [ ] `docs/scaling.md` covers horizontal scaling, CDN caching of segment-level screens, Redis sizing, per-instance breaker state, multi-region notes, SLOs (availability, p95, fallback rate) and the LLM cost model.
- [ ] A flag flip reaches every BFF replica without a redeploy.

## Phase 5: Mobile readiness, no mobile code (CAP-10)

Scope: a component gallery page; a dev panel showing raw JSON, rev and source; a renderer contract suite in `packages/sdui-schema`.

- [ ] The suite covers every catalog type, fallback behavior and unknown-type handling, and passes for `renderer-web`.
- [ ] `renderer-core` has zero DOM imports, enforced by a lint rule.
- [ ] `docs/adding-a-renderer.md` explains how a React Native/Expo renderer plugs into `renderer-core`, generates its caps manifest and maps actions to Expo Router.

## Phase 6: Architecture diagrams (CAP-11)

Read the actual packages, routes, middleware order, adapters and env config first. Draw the code as built, and flag every difference from this plan.

Each view has its own file under `docs/architecture/`:

| View | Direction | Content |
| --- | --- | --- |
| System context | Left to right | Browser, Next.js, BFF replicas behind a load balancer, Redis, flag provider, LLM provider, mocked Java services, CDN, OTel collector; future iOS/Android clients as dashed boxes |
| Request flow (sequence) | Top to bottom | `GET /v1/screens/:id`: middleware → flags → section loaders fanning out to Java with timeouts and breakers → KV content → `Screen.parse` → caps downgrade → ETag/304; plus `/generated` with its timeout-to-fallback branch |
| Monorepo and dependencies | Not stated | Packages and apps with import arrows: `sdui-schema` ← everything, `renderer-core` ← `renderer-web`, `java-clients` ← `bff` |

- Formats: Mermaid source (`.mmd`) per view, rendered to SVG and PNG with `@mermaid-js/mermaid-cli`; one `.drawio` file with all three views as pages.
- Style: one color per layer (client, BFF, data/infra, backend, external); every arrow labeled with its protocol or header; a legend on each view; about 15 nodes at most per view.

Checks:

- [ ] All three views render without errors and match the code.
- [ ] The `.drawio` file imports cleanly into Lucidchart or draw.io.
- [ ] `npm run diagrams` re-renders everything and runs in CI.
- [ ] The README links the three PNGs.
