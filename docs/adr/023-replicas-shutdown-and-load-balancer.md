# ADR 023: Replicas, shutdown and the load balancer

Status: accepted (Phase 4)

## Decision

- `infra/docker-compose.lb.yml` is a separate stack (not a profile of the normal file, whose BFF
  publishes a fixed port): HAProxy, 2+ BFF replicas (`BFF_REPLICAS`), Redis, mocks, a one-shot
  seed, and k6 behind the `load` profile.
- HAProxy rather than nginx, because its open-source build checks `/readyz` actively.
- On `SIGTERM` or `SIGINT` the BFF fails `/readyz`, keeps serving for `SHUTDOWN_DRAIN_MS` (3000;
  0 in development) with `Connection: close`, stops listening, lets requests in flight finish,
  then closes the upstream pool, Redis and telemetry. `SHUTDOWN_TIMEOUT_MS` (15000) is the hard
  deadline; Compose waits 20 s before killing.
- Keep-alive: the side that reuses a connection gives it up first. HAProxy drops idle server
  connections after 5 s and the BFF keeps them 65 s; the BFF pool drops idle upstream connections
  after 10 s and the mocks keep them 65 s.
- HAProxy retries a GET on another replica after a failed connection or an empty response. Other
  methods are never retried at that level.
- The upstream pool allows `UPSTREAM_CONNECTIONS` (256, was 128) per origin.
- Circuit breakers and the single-flight map for model calls stay per instance (INV-8 covers only
  state that instances must share).

- Less CPU per request, found by profiling under load; no check was removed:
  - The rate limiter and auth share one token verification per request, instead of one each.
  - Upstream calls use undici's `request` rather than its `fetch`.
  - Logs are written asynchronously. A hard crash can lose the last buffered lines.
- HAProxy's health check may take 5 s before it counts as failed, so that a busy replica is not
  ejected onto the others. A draining replica answers 503 at once.

## Consequences

The drain time must exceed the balancer's detection time (here two checks, 500 ms apart). A
deployment behind a slower health check needs a longer `SHUTDOWN_DRAIN_MS`.

Upstream calls no longer follow redirects or accept compressed bodies.
