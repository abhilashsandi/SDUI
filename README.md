# Server-driven UI PoC, web first

A Hono BFF composes screens as JSON; clients render them. This repo is at **Phase 6
(architecture diagrams)**: four screens built from templates, KV content and mocked Java data,
server-rendered by Next.js, with flagged variants, downgrade for older clients, ETags, per-section
circuit breakers, an offline last-good screen, model-arranged home and offers screens that fall back
to the templates, Redis-backed shared state so that replicas can run behind a load balancer, and a
shared behaviour suite for adding further renderers.

## Architecture

Start with the [technical overview](docs/tech-overview.md): tech stack, structure and endpoints.
For a presentation, open `docs/slides/index.html` in a browser (arrow keys move, F is full screen).

As-built diagrams ([notes and differences from the plan](docs/architecture/README.md)):

- [System context](docs/architecture/system-context.png)
- [Request flow](docs/architecture/request-flow.png)
- [Monorepo dependencies](docs/architecture/dependencies.png)

The two sketches below are a quick overview.

The dashed arrows apply when `STATE_STORE=redis`; the default reads the files instead. Behind a load
balancer there are several BFF replicas (`infra/docker-compose.lb.yml`).

```mermaid
flowchart LR
  browser["Browser"]
  web["apps/web<br/>Next.js :3000"]
  bff["apps/bff<br/>Hono :4000"]
  kv[("KV + flag files")]
  caps[("caps manifests")]
  mocks["mocks<br/>offers + profile :4010"]
  llm["LLM<br/>mock or Gemini"]
  prom["Prometheus scraper"]
  redis[("Redis")]

  browser -- "HTML (SSR)" --> web
  web -- "GET /v1/screens, Bearer" --> bff
  browser -- "screens, actions, Bearer" --> bff
  browser -- "IndexedDB (last-good)" --> browser
  bff -- "content, flags" --> kv
  bff -- "X-SDUI-Caps lookup" --> caps
  bff -- "OpenAPI/HTTP" --> mocks
  bff -- "segment + offers, HTTPS" --> llm
  prom -- "GET /metrics :9464" --> bff
  bff -. "content, flags, cache, rate limit (RESP)" .-> redis
```

```mermaid
flowchart BT
  schema["sdui-schema"]
  core["renderer-core"]
  rweb["renderer-web"]
  clients["java-clients"]
  core --> schema
  rweb --> core
  web["apps/web"] --> rweb
  bff["apps/bff"] --> schema
  bff --> clients
  mocks --> clients
```

| Path | What it holds |
| --- | --- |
| `packages/sdui-schema` | The only definition of screens, nodes, components, actions and tokens. `@sdui/schema/caps` (Node only) builds caps manifests; `@sdui/schema/contract` is the renderer contract suite |
| `packages/renderer-core` | `sanitizeSpec` (checks a screen before drawing), action handlers for json-render, telemetry hooks. No DOM (lint enforced) |
| `packages/renderer-web` | React DOM components, registry and token stylesheet. `<Renderer>` draws screens with Vercel's json-render, after our checks ([ADR 029](docs/adr/029-json-render-format.md)) |
| `packages/java-clients` | Types generated from the OpenAPI specs, plus `openapi-fetch` client factories |
| `apps/bff` | Middleware, screen, action and preview routes, templates, section loaders, `KvStore`, `CacheStore`, `FlagProvider`, `LlmProvider` and `RateLimiter` |
| `apps/bff/content/screens.json` | Copy and section order per screen |
| `apps/bff/content/flags.json` | Variant rollout percentages |
| `apps/bff/caps` | One published caps manifest per client build |
| `apps/web` | One page per route, server-side fetch, actions mapped to the Next router |
| `mocks` | OpenAPI 3.1 specs and a Hono app standing in for the two Java services |
| `e2e` | The Playwright flow |
| `infra` | Docker Compose (single and load-balanced) and the HAProxy config |
| `load` | The k6 script and the script that runs the whole load test |
| `docs/adr` | Decisions and deviations |
| `docs/architecture` | As-built diagrams: Mermaid sources, SVG, PNG and draw.io |
| `scripts/diagrams` | Renders the diagrams and checks the draw.io file |

## Run

You need Node 26. pnpm is pinned in `package.json`; no global install is needed:

```sh
npx -y pnpm@12.26.0 install
npx -y pnpm@12.26.0 dev        # web :3000, BFF :4000, mocks :4010
```

The commands below are written as `pnpm`; prefix them the same way if pnpm is not installed.

| Command | Does |
| --- | --- |
| `pnpm dev` | Runs everything in watch mode |
| `pnpm build` / `lint` / `typecheck` / `test` | The CI checks |
| `pnpm --filter @sdui/web caps:publish` | Publishes the web caps manifest to the BFF |
| `pnpm clients:generate` | Regenerates clients after a spec change |
| `pnpm clients:check` | Fails if the committed clients differ from the specs |
| `npm run diagrams` | Re-renders the architecture diagrams (needs Edge or Chrome) |
| `docker compose -f infra/docker-compose.yml up --build -d --wait` | bff, mocks, redis and web in containers |
| `docker compose -f infra/docker-compose.yml down` | Stops them |
| `docker compose -f infra/docker-compose.lb.yml up --build -d --wait` | 2 BFF replicas, HAProxy (:4080), Redis, mocks |
| `docker compose -f infra/docker-compose.lb.yml down` | Stops them |
| `node load/run.mjs` | Load test: starts the stack, runs k6, stops it ([results](docs/load-test.md)) |

Environment variables are listed in [.env.example](.env.example). All have defaults when
`NODE_ENV` is `development` or `test`, which `pnpm dev` and Compose set. Anywhere else `NODE_ENV`
counts as `production` and `JWT_SECRET` is required.

### Replicas and shared state

`STATE_STORE=redis` with `REDIS_URL` moves content, flags, the model cache and the rate limit into
Redis (ADR 022). Fill it once with `pnpm --filter @sdui/bff seed` (after a build); the load-balanced
stack does that itself. Then, on that stack:

```sh
# Flip a flag: every replica applies it within a second, with no redeploy
docker compose -f infra/docker-compose.lb.yml exec redis   redis-cli HSET sdui:flags home.variant '{"default":"a","rollout":{"b":100}}'
# Change content: the next request shows it
docker compose -f infra/docker-compose.lb.yml exec redis   redis-cli SET sdui:kv:home '{"copy":{"greeting":"Hello, {name}"}}'
# More replicas
BFF_REPLICAS=4 docker compose -f infra/docker-compose.lb.yml up -d --wait
```

The Redis adapter tests run when `REDIS_TEST_URL` is set (CI sets it):

```sh
docker run --rm -d --name sdui-test-redis -p 127.0.0.1:6399:6379 redis:8-alpine
REDIS_TEST_URL=redis://127.0.0.1:6399 pnpm test
docker stop sdui-test-redis
```

[docs/scaling.md](docs/scaling.md) covers scaling, SLOs and model cost.

### Gallery, developer panel and a second renderer

<http://localhost:3000/gallery> shows every catalog type, and needs no BFF. Under `pnpm dev`, a
developer panel below each screen shows its raw JSON, `rev` and `source`; a production build shows
it only with `SDUI_DEV_PANEL=true`.

<http://localhost:3000/playground> is an editor for screen JSON with a live preview beside it. It
explains the line under the cursor, suggests allowed values and points out mistakes. The names and
values come from `@sdui/schema`; the explanations are in `apps/web/lib/playground/docs.ts`. Nothing
typed there is saved or sent ([ADR 027](docs/adr/027-json-playground.md)).

[docs/adding-a-renderer.md](docs/adding-a-renderer.md) explains how a React Native/Expo renderer
plugs into `renderer-core` and runs the renderer contract suite (ADR 025).

### Generated screens

Open <http://localhost:3000/generated>. The mock model is the default and needs no key.
[docs/demo-phase-3.md](docs/demo-phase-3.md) covers Gemini, forced failures and metrics.

### Roll out, downgrade, degrade, go offline

[docs/demo-phase-2.md](docs/demo-phase-2.md) walks through the four Phase 2 demonstrations.

### Change a screen without redeploying

Edit [apps/bff/content/screens.json](apps/bff/content/screens.json) while `pnpm dev` or Compose is
running, then reload the page. For example, change `home.copy.greeting` or reorder
`home.sections`. An invalid entry is logged and the built-in default is served.

### Call the BFF

```sh
TOKEN=$(curl -s -X POST http://localhost:4000/v1/dev/token | node -pe "JSON.parse(require('fs').readFileSync(0)).token")
curl -H "Authorization: Bearer $TOKEN" http://localhost:4000/v1/screens/home   # no caps: v1 cards
curl -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"displayName":""}' http://localhost:4000/v1/actions/profile.update   # 422
```

### End-to-end test

It runs the built apps on ports 3300, 4300 and 4310.

```sh
pnpm build
pnpm --filter @sdui/e2e exec playwright install chromium   # once
pnpm --filter @sdui/e2e e2e
```

To use an installed browser instead of downloading one, set `PW_CHANNEL=msedge` or `chrome`.

### Mock services

```sh
curl http://localhost:4010/offers
curl http://localhost:4010/profiles/user-1
curl "http://localhost:4010/offers?lat=200"   # delayed 200 ms (capped at 10000)
curl "http://localhost:4010/offers?fail=1"    # 503
```

Prism can serve the specs instead, with example responses and request validation. It has no
`?lat=`/`?fail=` and is downloaded on first use:

```sh
pnpm --filter @sdui/mocks prism:offers     # :4011
pnpm --filter @sdui/mocks prism:profile    # :4012
```

## Add a component

1. Add its props to `catalog` in `packages/sdui-schema/src/catalog.ts`. Use a strict object,
   token enums for anything visual, and `CdnUrl` for images. No logic, CSS or pixel values.
2. A new version of an existing component is a new type (`OfferCardV2`), never a changed one.
   Within a `schemaVersion`, only add: new types, or new optional props.
3. Add a valid example to `valid` in `catalog.test.ts`, plus rejection cases.
4. Add its render function to `packages/renderer-web/src/components` and register it in
   `registry.ts` (no hooks: see ADR 014). The build derives the caps manifest from the registry.
   Publish it with `pnpm --filter @sdui/web caps:publish` and commit the new file in
   `apps/bff/caps`; keep the old ones (ADR 016). Never add it to the baseline.
5. Add its contract fixture in `packages/sdui-schema/src/contract/type-cases.ts` and its gallery
   examples in `apps/web/lib/gallery.ts`, and explain it in `apps/web/lib/playground/docs.ts` (none
   of these compiles without it). Add it to the "every catalog type" test in `Renderer.test.tsx`.
6. Update the template's fixtures, bump its `rev`, and review the snapshot diff
   (`pnpm --filter @sdui/bff exec vitest run -u`).

## Not yet

- The 1,000 requests/s latency target is not met on the test laptop ([docs/load-test.md](docs/load-test.md)).
- No load shedding: past capacity, screens degrade instead of being refused.
- Images point at `cdn.example.com`, which serves nothing. The web app swaps the sample ones for
  local photos (`apps/web/lib/web-registry.ts`); any other image is broken.
