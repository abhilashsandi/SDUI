# ADR 019: Model-arranged screens

Status: accepted (Phase 3)

## Decision

- `GET /v1/screens/:id/generated` exists for `home` and `offers`. The other screens hold a form or
  a claim action that sections cannot express, so they answer 404.
- The model chooses from eight strict section types: `greeting`, `hero`, `offerList`,
  `featuredOffer`, `infoBanner`, `ctaRow`, `profilePrompt` and `emptyState`. No type has a field
  for a URL, image, action or node type. Buttons take a route from `home`, `offers`, `profile`.
  Text is length-limited and may not contain links or angle brackets.
- Output that fails the schema is rejected whole. An unknown or repeated offer id only drops that
  item; if nothing is left, the template is served.
- The model is told the screen, segment, locale and up to 20 offers (id, title, description,
  badge). Nothing about a user.
- `compose()` adds the user's name, offer details and button labels from KV content on every
  request.
- The flag `llm.screens` has the string variants `off` (used when the flag is missing or broken)
  and `on` (set in `flags.json`), so it rolls out by
  percentage like any other flag.
- The template and the generated screen share one data load. The model needs the offer list, so
  its call starts after that load, with the template already built.
- The provider is `mock` unless `LLM_PROVIDER=gemini`. The Gemini model is `LLM_MODEL`, default
  `gemini-3.5-flash-lite` (stable, low latency; checked against the models API), with thinking
  `minimal`, through AI SDK 7 `generateText` + `Output.object`, without retries.

## Consequences

Model wording is shown to users without review, within the limits above: the checks bound its
shape, not its truth. A segment sees the same arrangement until the cache entry expires.
