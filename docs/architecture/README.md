# Architecture, as built

Drawn from the code, `infra/` and the env schema, not from the plan.

| View | Source | Rendered |
| --- | --- | --- |
| System context | [system-context.mmd](system-context.mmd) | [PNG](system-context.png), [SVG](system-context.svg) |
| Request flow | [request-flow.mmd](request-flow.mmd) | [PNG](request-flow.png), [SVG](request-flow.svg) |
| Monorepo dependencies | [dependencies.mmd](dependencies.mmd) | [PNG](dependencies.png), [SVG](dependencies.svg) |

[diagrams.drawio](diagrams.drawio) holds all three as pages, for draw.io or Lucidchart.

## Update them

Edit a `.mmd` file, then run `npm run diagrams` (after `pnpm install`) and commit the results.

- It renders SVG and PNG, rebuilds `diagrams.drawio` from the same sources and checks its structure.
  `npm run diagrams:test` tests that check and that a broken source fails. CI runs both.
- Do not edit `diagrams.drawio` here: it is overwritten, and CI fails if it differs from the sources.
- A new flowchart node needs a `%% at <id> <column> <row>` line, which places it in draw.io. The
  draw.io builder reads only the Mermaid syntax these files use and rejects anything else.
- Rendering needs a Chromium. An installed Edge or Chrome is used; set `PUPPETEER_EXECUTABLE_PATH`
  to pick another. Nothing is downloaded at install.

## Differences from the plan

### Deployment

- **No CDN.** `cdn.example.com` is only an allowlist entry for image URLs, and nothing serves it.
  The web app replaces the known sample URLs with photos in `apps/web/public/media`.
  No screen response is shared-cacheable: all are `private, no-cache` (or `no-store`). Segment-level
  CDN caching is described in [scaling.md](../scaling.md) but not built.
- **No OTel collector,** and `infra/` has no config for one. Traces leave over OTLP/HTTP only when
  `OTEL_EXPORTER_OTLP_ENDPOINT` is set. Metrics are not sent through a collector: the BFF offers them
  to Prometheus on port 9464, and no Prometheus is deployed either.
- **Trace context stops at the BFF.** Calls to the Java services carry no `traceparent` and no
  `X-Request-Id`. The web app is not instrumented, and its client telemetry only writes to the
  browser console.
- **The load balancer is HAProxy,** only in `infra/docker-compose.lb.yml`. That stack has no web
  app: k6 and manual calls reach it on port 4080. The default stack and `pnpm dev` run one BFF that
  the browser and Next.js call directly.
- **Redis is optional.** The default `STATE_STORE=memory` reads the content and flag files and keeps
  the model cache and rate limit in the process, although the default Compose stack also starts Redis.
  The one-off seed job that fills Redis in the load-balanced stack is not drawn.
- **The flag provider is not a service.** It is the OpenFeature SDK inside each BFF, over a JSON file
  or a Redis hash.
- **One mock process** stands in for both Java services.
- **The LLM is a mock inside the BFF** unless `LLM_PROVIDER=gemini`.
- **The browser calls the BFF directly** (CORS) for refetches and actions, besides Next.js SSR. The
  token comes from the BFF's mock issuer, `POST /v1/dev/token`, through the web app's `proxy.ts`.
- **iOS and Android** do not exist. They are drawn dashed.

### Request flow

- **Middleware order** is as planned, with additions: a request-log step after the request ID; the
  rate limiter verifies the JWT itself to pick its key and skips the two probes; outside development
  `/v1/admin/*` answers 404 before auth; auth skips the dev-token path; caps runs only on
  `/v1/screens/*`.
- **KV content loads in parallel with the section loaders,** not after them.
- **Flags are read only where there is a choice:** `home.variant` for the home screen, and
  `llm.screens` for generated screens.
- **The template is not built in parallel with the model call.** Data loads first, the template is
  built and validated, and only then is the model asked. The 2.5 s deadline counts from the start of
  the request.
- **`/generated` exists only for `home` and `offers`.**
- **The model-cache key's "catalog rev" also hashes the offers sent to the model,** so a change in
  the offers list is a new key. The key is screenId + segment + locale + catalog rev + prompt rev.
- **A caps manifest file is read once per hash,** then kept in memory by each instance.
- **Not drawn:** `POST /v1/actions/:endpointId` (to Java with the 1 s upstream timeout, no circuit
  breaker), the admin preview, the probes, and the opt-in background cache fill (ADR 021).

### Dependencies and style

- **Not everything imports `sdui-schema`:** `java-clients` and `mocks` do not.
- **More import arrows than planned:** `apps/web` also imports `renderer-core` and `sdui-schema`
  directly, and `mocks` imports types from `java-clients`.
- **A sixth colour,** "shared contract", marks `sdui-schema` in the dependency view.
- **Import arrows carry no protocol or header,** so they are labelled with what is imported. In the
  request flow, calls inside the BFF are labelled `call`.
- **The sequence view** colours columns by layer, and a note stands in for a legend box.
