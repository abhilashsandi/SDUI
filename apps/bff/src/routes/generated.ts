import { Screen } from '@sdui/schema';
import { Hono } from 'hono';
import { compose } from '../llm/compose.js';
import { LlmError, type LlmInput } from '../llm/provider.js';
import type { createSectionSource, Sections } from '../llm/section-source.js';
import type { SafeOffer } from '../loaders/offers.js';
import type { GeneratedMetrics } from '../metrics.js';
import { GENERATED_SCREENS } from '../screens/compose.js';
import type { AppEnv } from '../variables.js';
import { LOCALE, screenRequest, sendScreen, type ScreenDeps } from './screens.js';

export interface GeneratedDeps extends ScreenDeps {
  sectionsFor: ReturnType<typeof createSectionSource>;
  /** From the start of the request, so loading data leaves the model less time. */
  timeoutMs: number;
  metrics: GeneratedMetrics;
}

const MAX_PROMPT_OFFERS = 20;
/** Enough for the model to judge an offer; shorter prompts answer sooner and cost less. */
const MAX_PROMPT_TEXT = 160;
const clip = (value: string) => value.slice(0, MAX_PROMPT_TEXT);

/** Picks field by field, so nothing else about an offer or a user reaches the model. */
const promptOffers = (offers: readonly SafeOffer[]): LlmInput['offers'] =>
  offers.slice(0, MAX_PROMPT_OFFERS).map(({ id, title, description, badge }) => ({
    id,
    title: clip(title),
    ...(description && { description: clip(description) }),
    ...(badge && { badge: clip(badge) }),
  }));

/** A model arranges the screen; whenever that fails, the template is served instead (INV-15). */
export function generatedRoutes(deps: GeneratedDeps) {
  return new Hono<AppEnv>().get('/:id/generated', async (c) => {
    const id = GENERATED_SCREENS.find((screen) => screen === c.req.param('id'));
    if (!id) return c.json({ error: 'not_found' }, 404);

    const started = performance.now();
    const deadline = AbortSignal.timeout(deps.timeoutMs);
    const { segment, flagContext, request } = await screenRequest(c, deps, id);
    const { logger } = request;
    const enabled = (await deps.flags.variant('llm.screens', ['off', 'on'], flagContext)) === 'on';
    const parts = await deps.compose.parts(id, request);
    // Built before the model is asked, so the fallback is ready the moment it is needed.
    const template = Screen.parse(parts.template());

    let screen: Screen | undefined;
    let reason: string | undefined;
    let cache: Sections['cache'] | 'none' = 'none';
    if (!enabled) reason = 'flag_off';
    else if (!parts.offers) reason = 'data_unavailable';
    else {
      const { offers, profile, copy } = parts;
      try {
        const result = await deps.sectionsFor(
          { screenId: id, segment, locale: LOCALE, offers: promptOffers(offers) },
          deadline,
          {
            logger,
            onDropped: deps.metrics.droppedOffers,
            onModelCall: deps.metrics.modelCall,
          },
        );
        cache = result.cache;
        const rev = `${id}-llm-${result.rev}`;
        const input = { screenId: id, rev, offers, profile, copy };
        screen = Screen.parse(compose(result.sections, input));
      } catch (error) {
        const known = error instanceof LlmError;
        reason = known ? error.reason : 'internal_error';
        // A known failure carries only safe details; anything else is a bug to see whole.
        logger.warn(known ? { ...error.detail } : { err: error }, 'generation failed');
      }
    }

    const seconds = (performance.now() - started) / 1000;
    deps.metrics.request({ screen: id, reason, cache, seconds });
    if (reason !== undefined) logger.warn({ screenId: id, reason }, 'served the template');
    const answer = screen ?? { ...template, source: 'fallback' as const };
    return sendScreen(c, answer, id, request.variant);
  });
}
