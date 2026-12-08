# ADR 024: Load test method and SLO targets

Status: accepted (Phase 4). Builder decisions on two open questions of the initiative.

## Decision

- SLO targets for the PoC: availability 99.9%, screen p95 under 150 ms, generated-screen fallback
  rate under 5%.
- The 1,000 requests/s result counts on the developer laptop it was measured on, with the load
  generator on the same machine. Hardware and Docker limits are recorded with the result.
- The test drives `GET /v1/screens/home` (the screen with the most upstream calls) at a constant
  arrival rate, as 5,000 users, with authentication, rate limiting, validation, downgrade (one
  request in ten sends no caps), ETags and request logging all on. Dropped iterations and degraded
  sections fail the run.

## Consequences

The fallback-rate SLO is not met with the live model measured in ADR 021: free-tier Gemini answered
in 10 to 20 s against a 2.5 s deadline, so without background fill every request falls back.
