# Scaling

How the BFF grows past one instance. Measured numbers come from [load-test.md](load-test.md);
everything marked "not built" is a design note.

## Horizontal scaling

The BFF holds no state that instances must share (INV-8). With `STATE_STORE=redis`, content,
flags, the model cache and the rate limit live in Redis, so any replica can answer any request.

- **Unit of scale:** one container per CPU core. A Node process runs JavaScript on one thread, so
  extra cores given to one replica are mostly unused. Add replicas, not cores.
- **Autoscaling signal:** CPU per replica (scale out near 60%) or event-loop lag. Request latency
  alone is a late signal, and includes the backends.
- **Sizing:** on the test laptop one replica carried at most about 200 requests/s of the home screen
  within the p95 target, with little margin. Measure again on the target hardware before using that figure.
- **Worked example (assumed traffic):** 300,000 daily users × 20 screens = 6 million a day, 70
  requests/s on average, about 700 at a 10× peak. At 200 per replica that is 4 replicas plus
  spares for deploys and zone loss: 6 in all.
- **Deploys:** replace one replica at a time. On `SIGTERM` it fails `/readyz`, serves for
  `SHUTDOWN_DRAIN_MS`, then finishes what is in flight (ADR 023). The drain time must exceed the
  balancer's detection time.
- **Overload (not built):** the BFF accepts every request. Past capacity its event loop lags,
  section timeouts fire although the backends are healthy, and screens degrade. Shed load first: cap
  requests in flight, or answer 503 above a lag threshold, and give each backend a bulkhead.
- **Backends:** each screen request makes up to two upstream calls. 1,000 requests/s is up to
  2,000 calls/s to the Java services, which must be sized for it. `UPSTREAM_CONNECTIONS` bounds the
  connections per origin and replica.

## CDN caching of segment-level screens

Today every screen response is `private, no-cache` with an ETag (INV-12): the home screen carries
the user's name and its variant depends on the user. A CDN may forward it but never store it.

Segment-level output can be shared (**not built**):

- Serve it from its own path, for example `/v1/segments/:segment/screens/:id`, with no per-user
  data and no `Authorization` header. Never switch a per-user route to `public`.
- Cache key: screen id, template rev, segment, locale, variant hash, and the caps hash and schema
  version (the payload is downgraded per client).
- `Cache-Control: public, s-maxage=60, stale-while-revalidate=300`. A content or flag change then
  takes up to `s-maxage` to show, which gives up "next page load" (OKR-3) for those screens unless
  the publisher purges the CDN.
- Candidates: the offers list and the generated section arrangement, which is already cached per
  segment. The client would fetch personal parts separately.

Static assets and the images on the allowlisted CDN host can be cached today.

## Redis

| Data | Key | Size and traffic |
| --- | --- | --- |
| Content | `sdui:kv:<screen>` | A few KB in total; one `GET` per screen request |
| Flags | `sdui:flags` | One small hash; one `HGETALL` per replica per `FLAGS_CACHE_TTL_MS` |
| Model cache | `sdui:cache:*` | About 1-2 KB per screen × segment × locale × catalog revision; expires |
| Rate limit | `sdui:rl:*` | One counter per user active in the window; one script call per request |

- **Memory:** dominated by rate-limit counters. At an assumed 150 bytes per key, 300,000 users
  active in one minute need about 45 MB. A 1 GB instance is ample.
- **Throughput:** about 2 commands per screen request, so 2,000/s at 1,000 requests/s. In the load
  test Redis used about a tenth of one core and under 25 MiB.
- **Eviction:** `volatile-lru`, so that content and flags, which have no expiry, are never evicted.
- **Durability:** append-only file or snapshots; otherwise re-run the seed after a restart.
- **Availability:** a primary with a replica and automatic failover. During a failover the BFF
  serves default content and flags and does not limit (ADR 022), so treat Redis as a dependency of
  correct output, though not of availability.
- **Beyond one primary:** only the rate limit grows with traffic. Move it to its own instance, then
  use Redis Cluster (each script touches one key).

Flip a flag on every replica, within `FLAGS_CACHE_TTL_MS`:

```sh
docker compose -f infra/docker-compose.lb.yml exec redis \
  redis-cli HSET sdui:flags home.variant '{"default":"a","rollout":{"b":50}}'
```

## Per-instance circuit breakers

Each replica has its own breaker per section (ADR 017). It learns only from its own calls:

- A failing backend gets up to `BREAKER_FAILURES` (5) failures from each of N replicas before all
  have opened, and up to N trial calls per `BREAKER_RESET_MS` (10 s) afterwards.
- Replicas can disagree for a few seconds, so two requests may see different sections.
- One sick replica does not open the breakers of healthy ones. This is why the state is not shared.

At large N, add limits at the service mesh or the backend; keep the breakers local.

## Multi-region (not built, a non-goal)

- Run the BFF, its Redis and the Java services it calls in each region. A cross-region Redis or
  backend call would break the latency target.
- Publish content and flags from one writer to every region's Redis. Regions may differ for a
  moment, so keep sticky variants a function of user id and flag only, as they are now.
- Rate limits and the model cache stay regional: a user switching regions gets a fresh limit.
- Route by latency with health-based failover, and size each region to take a neighbour's load.
- Check data-residency rules before user ids or profiles cross regions.

## SLOs

| SLO | Target (30 days) | Measure |
| --- | --- | --- |
| Availability | 99.9% (43 minutes of failure) | Share of screen requests not answered 5xx, at the load balancer |
| Latency | p95 of `GET /v1/screens/:id` under 150 ms | `http_server_request_duration_seconds` per route |
| Generated fallback rate | Under 5% | `sdui_generated_fallbacks` over `sdui_generated_requests` |

- Also watch degraded sections (log line `section degraded`): such a response is a 200 and counts
  as available.
- **The fallback target is not met with the live model measured so far.** Free-tier
  `gemini-3.5-flash-lite` took 10 to 20 s on 2026-12-08, far beyond the 2.5 s deadline (ADR 021), so
  every uncached request falls back. Background fill helps only requests after the first answer.
  Meeting it needs a faster or provisioned model, or generating ahead of requests.

## LLM cost model

Calls follow cache misses, not requests.

```text
cost per day = calls per day × (input tokens × input price + output tokens × output price)
calls per day ≤ live keys × (86,400 / LLM_CACHE_TTL_SEC) × replicas that miss at once (1 to N)
live keys = generated screens × segments × locales × catalog revisions in use
```

Assumptions:

- Price of `gemini-3.5-flash-lite`, paid standard tier, per million tokens: **$0.30 input, $2.50
  output** including thinking. Read from
  [the pricing page](https://ai.google.dev/gemini-api/docs/pricing) on 2026-12-08; check it again
  before budgeting.
- 351 input and 147 output tokens per call, as measured with the two mock offers (ADR 021). The
  prompt grows with the number of offers (at most 20); output is capped at 1,000 tokens.
- 2 screens × 2 segments × 1 locale = 4 keys; TTL 300 s.

| Case | Calls per day | Cost |
| --- | --- | --- |
| One call per key per expiry | 1,152 | $0.54 a day, about $16 a month |
| Same, 6 replicas all missing together | 6,912 | $3.27 a day |
| No cache, 10 generated requests/s | 864,000 | about $409 a day |

One call costs about $0.00047, and at most about $0.0026 at the output cap.

The last case is what happens when the cache cannot fill: Redis is down, or the model is slower than
the deadline with background fill off. Cap it with a provider quota and an alert on the model-call
count, or turn `llm.screens` off. An aborted call may still be billed. The free tier costs nothing,
but its content may be used to improve Google's products.
