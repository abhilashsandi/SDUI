import { z } from 'zod';
import { SafeId } from '../ids.js';

/*
 * Everything a model may say (INV-14, INV-15). Objects are strict and there is no field for a
 * URL, image, action or node type: `compose()` supplies those.
 */

/*
 * Refused: control and bidi-override characters, markup, links, and anything shaped like a
 * domain or e-mail address (`evil.example`, `a@b.co`), so an injected offer text cannot make the
 * model advertise an address. "e.g." and "U.S." pass: one letter follows each dot.
 */
const UNSAFE_TEXT =
  /[\p{Cc}<>\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]|:\/\/|[\p{L}\p{N}]\.\p{L}{2}/u;

/** Plain display text. Links are refused so that a screen can never advertise an address. */
const text = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((value) => !UNSAFE_TEXT.test(value), 'must be plain text');

const Title = text(60);
const Sentence = text(160);
const ButtonLabel = text(30);

/** Routes a button may open. `offerDetail` needs an offer, so only offer cards lead there. */
export const CTA_ROUTES = ['home', 'offers', 'profile'] as const;

export const MAX_SECTIONS = 8;
export const MAX_LISTED_OFFERS = 6;

export const Section = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('greeting'),
    /** Without a name; the server adds the signed-in user's. */
    salutation: text(40),
    subtitle: Sentence.optional(),
  }),
  z.strictObject({ type: z.literal('hero'), title: Title, subtitle: Sentence.optional() }),
  z.strictObject({
    type: z.literal('offerList'),
    title: Title,
    offerIds: z.array(SafeId).min(1).max(MAX_LISTED_OFFERS),
  }),
  z.strictObject({ type: z.literal('featuredOffer'), headline: Title, offerId: SafeId }),
  z.strictObject({
    type: z.literal('infoBanner'),
    message: Sentence,
    tone: z.enum(['default', 'primary', 'success', 'warning']),
  }),
  z.strictObject({
    type: z.literal('ctaRow'),
    buttons: z
      .array(z.strictObject({ label: ButtonLabel, route: z.enum(CTA_ROUTES) }))
      .min(1)
      .max(3),
  }),
  z.strictObject({
    type: z.literal('profilePrompt'),
    message: Sentence,
    buttonLabel: ButtonLabel,
  }),
  z.strictObject({ type: z.literal('emptyState'), title: Title, message: Sentence.optional() }),
]);

export const ModelOutput = z.strictObject({
  sections: z.array(Section).min(1).max(MAX_SECTIONS),
});

export type Section = z.infer<typeof Section>;

/**
 * Removes offers that do not exist, and repeats of one already shown, then any section left
 * without an offer. Pure.
 */
export function pruneSections(
  sections: readonly Section[],
  offerIds: Iterable<string>,
): { sections: Section[]; dropped: number } {
  const available = new Set(offerIds);
  let dropped = 0;
  // Taking an id removes it, so it cannot be shown twice.
  const take = (id: string) => {
    const found = available.delete(id);
    if (!found) dropped += 1;
    return found;
  };
  const kept = sections.flatMap((section): Section[] => {
    if (section.type === 'featuredOffer') return take(section.offerId) ? [section] : [];
    if (section.type !== 'offerList') return [section];
    const ids = section.offerIds.filter(take);
    return ids.length > 0 ? [{ ...section, offerIds: ids }] : [];
  });
  return { sections: kept, dropped };
}
