---
title: 'Phase 4: scale readiness'
type: feature
ticket: ''
created: '2026-12-08'
status: built
baseline_revision: 'dd9d7263ad7fffc40e0f9dfe5a83425398a976a3'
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

**Problem:** Shared state is per process, so several BFF replicas disagree, and load behaviour is unknown.

**Approach:** Deliver Phase 4 (CAP-9): Redis adapters for KV, cache, rate limiting and flags; graceful shutdown; pool tuning; a load balancer with 2+ replicas; a k6 script; the load write-up and `docs/scaling.md`.

## Boundaries & Constraints

**Always:** INV-8, INV-9, INV-12 and the rest as they apply. Report measured load numbers exactly as observed; never weaken the test, thresholds or code paths (auth, validation, downgrade) to make the target pass. TypeScript strict, files under about 300 lines, tests alongside code.

**Never:** Phase 5+ work. No git push or commit. Never open `gemini_key.txt`; load tests never call a real LLM. Do not touch containers that are not this project's (for example `scale-lab-*`).

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| CAP-9 | Adapters | memory or Redis selected by env | Same adapter contract tests pass for both | Bad Redis URL fails startup naming the variable |
| CAP-9 | Shared state | two replicas | Same KV content, flags, LLM cache and one combined rate limit | No error expected |
| CAP-9 | Flag flip | change the flag in Redis | Every replica applies it without redeploy | Documented command |
| CAP-9 | Redis down | Redis stopped under traffic | Screens still served with default flags and content; rate limit fails open; `/readyz` stays 200 or documented | Logged, no request hangs |
| CAP-9 | Shutdown | SIGTERM with requests in flight | In-flight finish, readiness goes false, process exits | Hard deadline |
| CAP-9 | Rolling restart | one replica restarted during load | No failed requests, or the number is reported | Load balancer retries |
| OKR-1 | Load | k6, 1,000 RPS, 2+ replicas, mocks 80 ms | p95 < 150 ms and error rate reported | If missed, report the numbers and the bottleneck |

</intent-contract>

## Code Map

Phases 0-3 are committed. Existing interfaces: `KvStore`, `CacheStore`, `FlagProvider`, `RateLimiter`, `LlmProvider` in `apps/bff/src`. Compose is in `infra/` and already has Redis. Two timing-sensitive tests flake under parallel load (`flags.test.ts` 50% flip, breaker test in `resilience/section.test.ts`): make them deterministic. pnpm: `npx -y pnpm@12.26.0`. Docker Desktop is running; run k6 and the load balancer from official images. Use `npx ctx7@latest` for current docs.

## Tasks & Acceptance

**Execution:**
- [x] `apps/bff` adapters -- Redis `KvStore`, `CacheStore`, `RateLimiter` (atomic), `FlagProvider` (short local TTL is fine); seed script; shared contract tests run against a real Redis when available and in CI via a service container
- [x] `apps/bff` lifecycle -- graceful shutdown, readiness, undici and server keep-alive tuning aligned with the load balancer; mocks latency configurable by env
- [x] `infra/` -- load-balanced Compose profile with 2+ BFF replicas
- [x] `load/` -- k6 script for `GET /v1/screens/:id` with many users and thresholds; a script that runs the whole test
- [x] `docs/load-test.md` (hardware, method, results, bottleneck, next steps) and `docs/scaling.md` (horizontal scaling, CDN caching of segment-level screens, Redis sizing, per-instance breaker state, multi-region, SLOs for availability, p95 and fallback rate, LLM cost model)
- [x] CI, README, ADRs

**Acceptance Criteria:**
- OKR-1: WHEN k6 drives 1,000 RPS at 2+ replicas with 80 ms mocks, p95 shall be under 150 ms.
- CAP-9: WHEN a flag flips in Redis, every replica shall apply it.

## Implementation Notes

- All tasks built. **OKR-1 is not met on this machine:** at 1,000 RPS p95 was 1,083 ms (2 replicas, 1.9% failed) and 393 ms (3 replicas, 0 failed). Bottleneck: BFF CPU. Details in `docs/load-test.md`.
- Decisions and deviations: ADRs 022-024.

## Plan Change Log

## Review Triage Log

### 2026-12-08 — Review pass (Opus 5.5 verification)
- patch (fixed): a hung Redis cost about 760 ms per screen; added a breaker per Redis client, with tests.
- patch (fixed): the k6 degraded check missed the profile section; added a check.
- accepted miss: OKR-1 (p95 < 150 ms at 1,000 RPS) not met on this laptop; target unchanged.
- defer: no trace context is sent to the Java services (gap from earlier phases).

## Design Notes

Builder decisions (record as ADRs):
- SLO targets for the PoC: availability 99.9%, screen p95 < 150 ms, generated-screen fallback rate < 5% (note current live Gemini latency breaks this at the 2.5 s deadline).
- The test counts on this machine; record CPU, RAM and Docker limits.
- LLM cost model: state assumptions and formula; verify any price you quote against current docs and date it.

## Verification

**Commands:**
- `npx -y pnpm@12.26.0 install`, `clients:check`, `lint`, `typecheck`, `test`, `build` -- exit 0, twice in a row
- The load-test script -- results recorded
- Compose up/down for both the normal and load-balanced setups

## Auto Run Result

Status: built

Phase 4 code is verified. OKR-1 is NOT met on this hardware: at 1,000 RPS p95 was 393 ms (builder, 3 replicas, 120 s) and 416 ms (verifier rerun, 45 s); 400 RPS with 2 replicas passes (p95 122-133 ms). The limit is BFF CPU, with k6 on the same machine. See docs/load-test.md. Unverified: SIGTERM process test on Windows, GitHub CI.
