import { z } from 'zod';
import {
  AlignToken,
  AspectToken,
  ColorToken,
  DirectionToken,
  EmphasisToken,
  SpaceToken,
  TypographyToken,
} from './tokens.js';
import { BindStateRef } from './state.js';
import { CdnUrl } from './url.js';

export const TEXT_FIELD_MAX_LENGTH = 1000;
export const TEXT_FIELD_PATTERN_MAX_LENGTH = 200;

const Label = z.string().min(1);
const Id = z.string().min(1);

function isRegExp(source: string): boolean {
  try {
    new RegExp(source);
    return true;
  } catch {
    return false;
  }
}

/** OfferCard v1. */
const offerCardProps = z.strictObject({
  offerId: Id,
  title: Label,
  description: Label.optional(),
  ctaLabel: Label,
});

/**
 * Props per component type. Objects are strict, so unknown or raw style props fail (INV-18).
 * A new version of a component is a new type name, such as `OfferCardV2`.
 */
export const catalog = {
  Stack: z.strictObject({
    direction: DirectionToken.optional(),
    gap: SpaceToken.optional(),
    padding: SpaceToken.optional(),
    align: AlignToken.optional(),
    background: ColorToken.optional(),
  }),
  Text: z.strictObject({
    text: Label,
    typography: TypographyToken.optional(),
    color: ColorToken.optional(),
  }),
  Image: z.strictObject({
    url: CdnUrl,
    alt: z.string(),
    aspect: AspectToken.optional(),
  }),
  Button: z.strictObject({
    label: Label,
    emphasis: EmphasisToken.optional(),
    disabled: z.boolean().optional(),
  }),
  /**
   * `value` is usually `{ "$bindState": "/form/field" }`, so typing changes state. Errors from
   * the backend show from `/formErrors/<formId>/<name>`.
   */
  TextField: z.strictObject({
    formId: Id,
    name: Id,
    label: Label,
    value: z.union([z.string(), BindStateRef]).optional(),
    placeholder: z.string().optional(),
    required: z.boolean().optional(),
    maxLength: z.int().positive().max(TEXT_FIELD_MAX_LENGTH).optional(),
    pattern: z
      .string()
      .max(TEXT_FIELD_PATTERN_MAX_LENGTH)
      .refine(isRegExp, 'must be a valid regular expression')
      .optional(),
  }),
  OfferCard: offerCardProps,
  OfferCardV2: offerCardProps.extend({
    imageUrl: CdnUrl.optional(),
    badge: Label.optional(),
    expiresLabel: Label.optional(),
  }),
  SectionHeader: z.strictObject({
    title: Label,
    subtitle: Label.optional(),
  }),
  EmptyState: z.strictObject({
    title: Label,
    message: Label.optional(),
  }),
};

export type ComponentType = keyof typeof catalog;
export type ComponentProps<T extends ComponentType> = z.infer<(typeof catalog)[T]>;

export const COMPONENT_TYPES = Object.keys(catalog) as ComponentType[];

export function isComponentType(type: string): type is ComponentType {
  return Object.hasOwn(catalog, type);
}
