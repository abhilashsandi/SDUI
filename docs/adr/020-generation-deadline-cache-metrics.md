# ADR 020: Deadline, cache and metrics for generated screens

Status: accepted (Phase 3)

## Decision

- One deadline (`LLM_TIMEOUT_MS`, at most 2500) starts with the request and aborts the model call,
  so a timed-out request answers within 2.6 s even after a slow data load.
- The cache holds the validated sections, never a composed screen, so no per-user data enters it.
  The key is screenId + segment + locale + catalog rev + prompt rev. The catalog rev hashes the
  component types and the offers as the model sees them; the prompt rev hashes the prompt, the
  output schema and the provider and model. Entries live `LLM_CACHE_TTL_SEC` (300) and are
  validated again when read.
- `CacheStore` is in memory. Requests for the same key on one instance share one model call.
- Failures are not cached, and there is no circuit breaker on the model.
- The OpenTelemetry SDK serves Prometheus metrics on `METRICS_PORT` (9464), apart from the API
  and without authentication. Traces go out over OTLP/HTTP when `OTEL_EXPORTER_OTLP_ENDPOINT` is
  set.
- Fallback reasons: `flag_off`, `data_unavailable`, `timeout`, `rate_limited`, `provider_error`,
  `missing_api_key`, `invalid_output`, `empty_output`, `internal_error`.

## Consequences

While the provider is down or out of quota, every cache miss tries again and a hanging provider
costs each of those requests the full deadline. Replicas fill their own caches until Phase 4.
