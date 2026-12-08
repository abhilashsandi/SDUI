# ADR 021: Optional background cache fill for slow models

Status: accepted (Phase 3 verification). Deviation option from the source prompt, off by default.

## Context

The prompt asks for a 2.5 s `AbortSignal` on the model call (OKR-2). On 2026-12-08 the free-tier
Gemini API answered `gemini-3.5-flash-lite` in 10.5 s and 20.4 s, and returned 503 ("high demand")
after 5 to 7 s, for a prompt of 351 tokens and an answer of 74 to 147 tokens with 0 thinking
tokens. Thinking (already `minimal`), prompt size and the output schema were not the cause:
leaving out the schema was no faster and the answer was invalid. With the call aborted at 2.5 s,
such a provider never fills the cache, so every request falls back.

## Decision

- `LLM_BACKGROUND_FILL` (default `false`) and `LLM_BACKGROUND_TIMEOUT_MS` (default 15000, at most
  60000).
- Off: unchanged. The call runs on the deadline of the request that started it and is aborted at
  `LLM_TIMEOUT_MS`.
- On: the call runs on its own signal, aborted at `LLM_BACKGROUND_TIMEOUT_MS`. Every request still
  stops waiting at its own deadline and serves the template with reason `timeout`, so the 2.6 s
  bound holds. If the call then succeeds, its validated sections go into the cache exactly as an
  on-time answer would, and later requests for that key are served from it. Requests that arrive
  while it runs join it, so one key never has two calls on one instance.
- Smaller reductions that apply either way: at most 1000 output tokens (an answer is under 600),
  and offer texts in the prompt are cut to 160 characters.

## Consequences

With the option on, a provider can be busy for up to `LLM_BACKGROUND_TIMEOUT_MS` per cache key
per instance after the request has gone, which spends quota on answers no request waited for. The
model-call histogram and its `outcome` label show those calls. The first requests for a key
still get the template; only later ones benefit.
