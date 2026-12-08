# Phase 3 demo: generated screens

Start the stack with `pnpm dev` and open <http://localhost:3000/generated>. The line above the
screen shows `Source: llm`, or `Source: fallback` when the template was served.

Commands are for a POSIX shell.

```sh
TOKEN=$(curl -s -X POST http://localhost:4000/v1/dev/token | node -pe "JSON.parse(require('fs').readFileSync(0)).token")
curl -s -w '\n%{time_total}s\n' -H "Authorization: Bearer $TOKEN" http://localhost:4000/v1/screens/home/generated
```

## Force each failure

Restart the BFF with one of these. The cache is in memory, so a restart also empties it.

| Setting | Result | Reason logged |
| --- | --- | --- |
| `LLM_MOCK_MODE=timeout` | Template after about 2.5 s | `timeout` |
| `LLM_MOCK_MODE=invalid` | Template | `invalid_output` |
| `LLM_MOCK_MODE=error` | Template | `provider_error` |
| `LLM_PROVIDER=gemini` without a key | Template | `missing_api_key` |

The flag needs no restart: set `"llm.screens": { "default": "off" }` in
`apps/bff/content/flags.json` and reload (`flag_off`).

## Use Gemini

Set the key in your shell only; never write it to a committed file.

```sh
export GOOGLE_GENERATIVE_AI_API_KEY=...   # your key
LLM_PROVIDER=gemini pnpm dev
```

The first request for a segment calls the model; later ones within `LLM_CACHE_TTL_SEC` do not.
A free-tier key is rate limited, which shows as `rate_limited`.

A slow provider (the free tier often takes over 2.5 s) never fills the cache, because each call
is aborted at the deadline. `LLM_BACKGROUND_FILL=true` lets the call finish after the template
was served, up to `LLM_BACKGROUND_TIMEOUT_MS`, so later requests get `Source: llm` (ADR 021).

## Metrics

```sh
curl -s http://localhost:9464/metrics | grep sdui_
```

| Question | PromQL |
| --- | --- |
| Fallback rate | `sum(rate(sdui_generated_fallbacks_total[5m])) / sum(rate(sdui_generated_requests_total[5m]))` |
| Fallbacks by reason | `sum by (reason) (rate(sdui_generated_fallbacks_total[5m]))` |
| p95 latency | `histogram_quantile(0.95, sum by (le) (rate(sdui_generated_duration_seconds_bucket[5m])))` |
| Cache hits | `sum by (cache) (rate(sdui_generated_requests_total[5m]))` |
