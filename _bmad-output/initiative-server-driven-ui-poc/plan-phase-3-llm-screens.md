---
title: 'Phase 3: LLM screens'
type: feature
ticket: ''
created: '2026-12-07'
status: built
baseline_revision: 'a65c40a5612516e0e98aae512e7eb57b30b67a35'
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
warnings: [oversized]
deferred: []
---

<intent-contract>

## Intent

**Problem:** Screens come only from hand-written templates.

**Approach:** Deliver Phase 3 (CAP-8): `GET /v1/screens/:id/generated`, where a model picks typed sections and `compose()` expands them, with mock and Google Gemini providers, validation, caching, template fallback and visible metrics.

## Boundaries & Constraints

**Always:** INV-5, INV-9, INV-12, INV-14, INV-15 and the rest as they apply. Model input is segment-level only: no user ID, name or other per-user data. The model never writes URLs, image sources, actions or node types. TypeScript strict, files under about 300 lines, tests alongside code.

**Never:** Phase 4+ work. No git push or commit. Never print, log, copy or commit the API key.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| CAP-8 | Success | flag on, mock provider | `source: "llm"`, passes `Screen.parse`, downgraded, ETag | No error expected |
| CAP-8 | Cache hit | same screen, segment, locale, catalog rev, prompt rev | No model call; per-user data composed fresh per request | No error expected |
| OKR-2 | Timeout | provider hangs | Template with `source: "fallback"` within 2.6 s; model call aborted | Reason logged and counted |
| INV-15 | Invalid output | unknown section type, extra URL field, unknown offer id, oversized text, non-JSON, zero sections | Never reaches a client: fallback (or the bad item dropped for unknown offer ids) | Reason logged and counted |
| CAP-8 | Provider error | 429, 500, missing API key | Fallback | Reason logged; missing key does not stop startup of the mock |
| CAP-8 | Flag off | `llm.screens` false | Template with `source: "fallback"`, no model call | Reason `flag_off` |
| CAP-8 | Bad cache entry | corrupted cached sections | Ignored and regenerated | Logged |
| INV-12 | Two users | same segment | Share cached sections, never each other's data | No error expected |
| CAP-8 | Metrics | after mixed requests | Fallback count by reason, total count and latency histogram (p95 derivable) are scrapeable | No error expected |

</intent-contract>

## Code Map

Phases 0-2 are committed. Reuse the screens route, templates, section loaders, `downgrade`, ETag, flags, env and OTel middleware in `apps/bff`. OTel currently has no SDK or exporter. Verify the current Vercel AI SDK structured-output API and the current Gemini model id with `npx ctx7@latest` before coding; do not rely on memory. pnpm: `npx -y pnpm@12.26.0`. Docker Desktop is running. `gemini_key.txt` at the repo root holds the user's Gemini key (it may have a `NAME=` prefix or quotes). For a live check only, load it into an environment variable of that one command without echoing it, e.g. `GOOGLE_GENERATIVE_AI_API_KEY="$(sed -E 's/^[A-Z_]+=//; s/["'"'"'\r ]//g' gemini_key.txt)" <command>`. The free tier is rate limited: keep live calls to a handful.

## Tasks & Acceptance

**Execution:**
- [x] `apps/bff` LLM -- `LlmProvider` interface; mock provider with selectable success/timeout/invalid/error modes; Gemini provider; zod section union; pure `compose()`
- [x] `apps/bff` route -- template build in parallel, 2.5 s `AbortSignal`, validate, cache validated sections behind `CacheStore` (in-memory), per-instance in-flight de-duplication, fallback with reason
- [x] `apps/bff` metrics -- OTel SDK with a Prometheus exporter on its own port; optional OTLP traces when an endpoint env var is set
- [x] `apps/web` -- a demo page showing the generated screen and its `source`
- [x] Compose, `.env.example`, README, ADRs, `docs/demo-phase-3.md`; tests for every matrix row

**Acceptance Criteria:**
- OKR-2: WHEN the model times out, the BFF shall return the template in at most 2.6 s.
- INV-15: IF model output is invalid, THEN it shall not reach any client.
- CAP-8: The metrics endpoint shall show fallback rate inputs and latency for p95.

## Implementation Notes

- Decisions are in ADR 019 and 020. `/generated` serves `home` and `offers`; other ids answer 404.
- AI SDK 7.1.1, `@ai-sdk/google` 4.0.133, default model `gemini-3.5-flash-lite`.
- The 2.5 s deadline starts with the request; template and model share one data load.
- Live Gemini, 2026-12-08: no `source: "llm"` within the deadline (one 503, four timeouts). A direct call with a 30 s limit returned valid output in 10.1 s.

## Plan Change Log

## Review Triage Log

### 2026-12-07 — Review pass (Opus 5.5 verification)
- `[medium]` `[patch]` model text could carry bare domains, mailto or bidi characters — rejected now.
- `[medium]` `[patch]` section timeout config could break the 2.6 s bound — startup refuses it.
- `[low]` `[defer]` 2.6 s margin is thin on an overloaded host.
- `[low]` `[defer]` some Gemini models reject thinkingLevel minimal.
- `[low]` `[defer]` two timing-sensitive tests flake under parallel load — Phase 4.

## Design Notes

Builder decisions (record as ADRs):
- Eight section types: `greeting`, `hero`, `offerList`, `featuredOffer`, `infoBanner`, `ctaRow` (route enum only), `profilePrompt`, `emptyState`. Sections reference offers by id.
- Cache the model's validated sections, not the composed screen, so per-user data never enters a shared cache. Key: screenId + segment + locale + catalog rev + prompt rev. Give entries a TTL.
- Default provider is `mock`; `LLM_PROVIDER=gemini` plus `GOOGLE_GENERATIVE_AI_API_KEY` selects Gemini. Model id comes from env with a verified default.

## Verification

**Commands:**
- `npx -y pnpm@12.26.0 install`, `clients:check`, `lint`, `typecheck`, `test`, `build` -- exit 0 (tests must not call the real API)
- Run the BFF with the mock in timeout mode and time the response; scrape metrics
- One or two live Gemini requests: record whether `source` is `llm`, the latency, and the fallback reason if not
- Compose up healthy; `down`

## Auto Run Result

Status: built

Verified by Opus 5.5: checks pass, 207 BFF tests, e2e 5/5, mock timeout 2.5 s, metrics, Compose. Live Gemini took about 10 s, so default requests fall back; the opt-in LLM_BACKGROUND_FILL served source llm from cache on the second request.
