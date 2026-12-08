# Server-driven UI PoC, web first

A Hono BFF composes screens as JSON; clients render them. This repo is at **Phase 3 (LLM
screens)**: four screens built from templates, KV content and mocked Java data, server-rendered by
Next.js, with flagged variants, downgrade for older clients, ETags, per-section circuit breakers,
an offline last-good screen, and model-arranged home and offers screens that fall back to the
templates.

## Architecture

Solid arrows work today. Dashed arrows arrive in the phase named.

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
  bff -. "Redis (Phase 4)" .-> redis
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
| `packages/sdui-schema` | The only definition of screens, nodes, components, actions and tokens. `@sdui/schema/caps` (Node only) builds caps manifests |
| `packages/renderer-core` | Tree planning, fallback and skip rules, action dispatcher, form store, telemetry hooks. No DOM (lint enforced) |
| `packages/renderer-web` | React DOM components, registry, `<Renderer>` and token stylesheet |
| `packages/java-clients` | Types generated from the OpenAPI specs, plus `openapi-fetch` client factories |
| `apps/bff` | Middleware, screen, action and preview routes, templates, section loaders, `KvStore`, `CacheStore`, `FlagProvider`, `LlmProvider` and `RateLimiter` |
| `apps/bff/content/screens.json` | Copy and section order per screen |
| `apps/bff/content/flags.json` | Variant rollout percentages |
| `apps/bff/caps` | One published caps manifest per client build |
| `apps/web` | One page per route, server-side fetch, actions mapped to the Next router |
| `mocks` | OpenAPI 3.1 specs and a Hono app standing in for the two Java services |
| `e2e` | The Playwright flow |
| `infra` | Docker Compose |
| `docs/adr` | Decisions and deviations |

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
| `docker compose -f infra/docker-compose.yml up --build -d --wait` | bff, mocks, redis and web in containers |
| `docker compose -f infra/docker-compose.yml down` | Stops them |

Environment variables are listed in [.env.example](.env.example). All have defaults when
`NODE_ENV` is `development` or `test`, which `pnpm dev` and Compose set. Anywhere else `NODE_ENV`
counts as `production` and `JWT_SECRET` is required.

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
5. Add it to the "every catalog type" test in `Renderer.test.tsx`.
6. Where a template uses it, give it a `fallback` node that older clients can render.
7. Update the template's fixtures, bump its `rev`, and review the snapshot diff
   (`pnpm --filter @sdui/bff exec vitest run -u`).

## Not yet

- Redis runs in Compose only (Phase 4), so each BFF instance has its own generated-screen cache.
- Images point at `cdn.example.com`, which serves nothing.
