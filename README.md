# Server-driven UI PoC, web first

A Hono BFF composes screens as JSON; clients render them. This repo is at **Phase 0
(foundations)**: the screen contract, mocked Java services, generated clients, a minimal BFF
and web app, Docker Compose and CI. No screen is served or rendered yet.

## Architecture

Solid arrows work today. Dashed arrows arrive in the phase named.

```mermaid
flowchart LR
  subgraph clients [Clients]
    web["apps/web<br/>Next.js :3000"]
  end
  bff["apps/bff<br/>Hono :4000"]
  mocks["mocks<br/>offers + profile :4010"]
  redis[("Redis")]

  web -- "HTTP /healthz" --> bff
  web -. "screens, actions (Phase 1)" .-> bff
  bff -. "OpenAPI/HTTP (Phase 1)" .-> mocks
  bff -. "Redis (Phase 4)" .-> redis

  schema["packages/sdui-schema"]
  javaClients["packages/java-clients"]
  schema -- "imported by" --> bff
  javaClients -- "types imported by" --> bff
  javaClients -- "types imported by" --> mocks
```

| Path | What it holds |
| --- | --- |
| `packages/sdui-schema` | The only definition of screens, nodes, components, actions and tokens. `@sdui/schema/caps` (Node only) builds caps manifests |
| `packages/java-clients` | Types generated from the OpenAPI specs, plus `openapi-fetch` client factories |
| `apps/bff` | Env validation, request ID, logging, probes and the pure `home` template |
| `apps/web` | Placeholder page that shows BFF health, fetched on the server |
| `mocks` | OpenAPI 3.1 specs and a Hono app standing in for the two Java services |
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
| `pnpm clients:generate` | Regenerates clients after a spec change |
| `pnpm clients:check` | Fails if the committed clients differ from the specs |
| `docker compose -f infra/docker-compose.yml up --build -d --wait` | bff, mocks, redis and web in containers |
| `docker compose -f infra/docker-compose.yml down` | Stops them |

Environment variables are listed in [.env.example](.env.example). All have defaults.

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
4. Where a template uses it, give it a `fallback` node that older clients can render.
5. Update the template's fixtures, bump its `rev`, and review the snapshot diff
   (`pnpm --filter @sdui/bff exec vitest run -u`).
6. From Phase 1: add it to the web renderer's registry, which feeds the caps manifest.

## Not in Phase 0

- No renderer packages (`renderer-core`, `renderer-web`). They arrive in Phase 1.
- CI does not publish the web caps manifest: that needs the web component registry (Phase 1).
- Redis runs in Compose only. Nothing connects to it until Phase 4.
- No screens or actions endpoints, flags, downgrade logic or LLM.

See [docs/adr/009-phase-0-scope.md](docs/adr/009-phase-0-scope.md).
