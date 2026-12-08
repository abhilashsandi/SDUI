# Load test

Measured 2026-12-08. Target (OKR-1): p95 of `GET /v1/screens/:id` under 150 ms at 1,000 requests/s,
with 2+ BFF replicas behind a load balancer and backends at 80 ms.

## Verdict

**The target is not met on the test laptop.** At 1,000 requests/s p95 was 1,083 ms with 2 replicas
(1.9% of requests failed) and 393 ms with 3 (none failed). p95 under 150 ms holds only up to about
400-600 requests/s here, with little margin. The limit is CPU.

## Hardware

| | |
| --- | --- |
| Machine | HP Spectre x360 13 laptop, on mains power, "Balanced" power plan |
| CPU | Intel i7-1165G7, 4 cores / 8 threads |
| RAM | 16 GB |
| OS | Windows 11, Docker Desktop 28.4.0 on WSL 2 |
| Docker limits | 8 CPUs, 7.6 GiB for the whole VM; no per-container limits |
| Also running | One unrelated container (a local Kubernetes node, about 0.3-0.5 CPU), left alone |

The load generator, load balancer, replicas, Redis and mocks all share this machine.

## Method

`node load/run.mjs` starts `infra/docker-compose.lb.yml`, runs `load/screens.js` with k6 2.4.0
inside the Compose network, samples `docker stats`, writes `load/results/<label>.json` (not
committed) and stops the stack.

- HAProxy 3.2.28, `leastconn`, in front of the replicas. Mocks add 80 ms to every call.
- `GET /v1/screens/home`: the screen with the most backend work (profile and offers, in parallel).
- Constant arrival rate for 120 s, after a 30 s ramp that is not counted.
- 5,000 users with their own HS256 tokens. Authentication, Redis rate limiting, flags, KV content,
  schema validation, downgrade (one request in ten declares no caps), ETags, metrics and one log
  line per request are all on. `NODE_ENV=production`. No real model is ever called.
- Pass needs p95 < 150 ms, failures < 0.1%, under 0.1% of iterations dropped by k6, and under 0.1%
  failed checks. A check fails when a 200 arrives without offer cards or without the user's name
  (a degraded offers or profile section). The profile check was added during independent
  verification: only the "Independent verification reruns" include it; the other runs checked
  offers only.

## Results

Full 120 s runs, final code:

| Run | Achieved RPS | p50 | p95 | p99 | max | Failed requests | Degraded or failed checks | Dropped by k6 | Pass |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2 replicas, 1,000 | 975.6 | 314 ms | 1,083 ms | 5,260 ms | 10,027 ms | 2,240 of 117,070 (1.9%) | 61,610 | 2,931 | **No** |
| 3 replicas, 1,000 | 996.0 | 177 ms | 393 ms | 582 ms | 2,435 ms | 0 of 119,522 | 0 | 478 | **No** |
| 3 replicas, 600 | 598.2 | 94 ms | 145 ms | 437 ms | 2,661 ms | 0 of 71,784 | 0 | 217 | **No** (drops) |

- In the 2-replica run about a quarter of the checks failed: failed requests, plus 200s that had
  lost their offers. The failures by status were not captured; the 10 s maximum is the timeout limit
  of k6 and HAProxy.
- The 600 run met the latency and error limits but k6 dropped 217 iterations (limit 72), so it does
  not count as a pass.

### Independent verification reruns (45 s and 30 s, with the profile check)

| Run | Achieved RPS | p95 | p99 | Failed requests | Failed checks | Dropped by k6 | Pass |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 3 replicas, 1,000, 45 s | 994.1 | 416 ms | 558 ms | 0 of 44,736 | 0 | 264 (limit 45) | **No** |
| 2 replicas, 400, 30 s | 400.0 | 133 ms | 172 ms | 0 of 12,000 | 0 | 0 | Yes |

They agree with the runs above: the miss at 1,000 requests/s holds, with each BFF replica at about
100% CPU.

### Rolling restart under load

Every replica is restarted in turn, a third of the way into the 120 s run.

| Run | Requests | Failed | Degraded | p95 | p99 | max |
| --- | --- | --- | --- | --- | --- | --- |
| 2 replicas, 400 | 48,001 | **0** | 0 | 152 ms | 317 ms | 1,298 ms |
| 3 replicas, 600 | 72,001 | **0** | 0 | 198 ms | 310 ms | 891 ms |

No request failed. Latency rises while a replica is away, because the others carry its share: p95
went over 150 ms in both. Keep spare capacity for deploys.

### Shorter runs (45 s), to find the limit

| Replicas | RPS | p95 | Failed requests | Pass |
| --- | --- | --- | --- | --- |
| 2 | 400 | 122 ms | 0 | Yes |
| 2 | 600 | 191 ms | 0 | No |
| 3 | 800 | 222 ms | 0 | No |
| 4 | 1,000 | 427 ms | 0 | No |

Runs on this laptop vary widely: an earlier set (with the mock bug below, so not strictly comparable) measured 551 ms for 3 replicas at 1,000
and 135 ms for 3 at 600 over 120 s with no drops.

### Effect of the tuning

Like for like, 45 s at 1,000 requests/s, before and after the code changes in ADR 023:

| Replicas | p95 before | p95 after |
| --- | --- | --- |
| 2 | 2,069 ms | 1,129 ms |
| 3 | not run | 551 ms |
| 4 | 1,454 ms | 718 ms |

In these runs, and in the first ones, a pattern bug in the mocks left the load users without a
profile (a 404 and a warning per request). It is fixed, and the tables above this one were all
measured after the fix.

The very first run (2 replicas, 120 s) had p95 1,820 ms and 4,127 failures (3.5%). HAProxy then
ejected a replica whose health check took 2 s, and under overload ejected both at once. The check
now has 5 s.

## Bottleneck

**The JavaScript thread of each BFF replica, then the laptop's four physical cores.**

CPU during the 3-replica, 1,000 run (100% = one thread):

| BFF, each | k6 | HAProxy | Mocks | Redis |
| --- | --- | --- | --- | --- |
| about 98% | 80% | 32% | 27% | 9% |

- The backends and Redis are nearly idle, so waiting is not the problem: the BFF cannot get through
  its own work. One screen cost roughly 3 ms of replica CPU (3 × 98% at 996 requests/s).
- With 2 replicas each needs about 1.5 s of CPU every second, more than one thread has. Queues grow,
  the 800 ms section timeout fires on calls the mocks answered in 80 ms, the breakers open and
  screens lose sections.
- A fourth replica did not help: replicas, k6 and the rest then compete for four physical cores.
- A CPU profile showed no single hot spot. The cost is spread over HTTP handling, the two upstream
  calls, schema validation, token verification, Redis, hashing the ETag and logging.

## How to scale past it

In order:

1. **More cores for replicas.** The BFF is stateless, so add one replica per core. At the measured
   cost, 1,000 requests/s keeps about 3 cores busy, so plan 5 or 6 replicas on dedicated cores to
   stay near 60%. This is an estimate: it has not been run.
2. **Measure properly:** load generator on a separate machine, replicas on server CPUs.
3. **Shed load** instead of degrading when a replica is full (see [scaling.md](scaling.md)).
4. **Reduce cost per request**, measuring each: cache the offers response per replica for a second
   or two (one fewer upstream call), reuse the imported JWT key or verify at the gateway, try a
   glibc base image and a larger V8 young generation, and sample success logs if operations allow.

## Reproduce

```sh
node load/run.mjs                                   # 2 replicas, 1,000 RPS, 120 s
node load/run.mjs --replicas 3
node load/run.mjs --replicas 3 --rate 600
node load/run.mjs --rate 400 --rolling-restart
```

It exits non-zero when a threshold is missed.
