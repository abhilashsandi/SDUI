import { z } from 'zod';

/** Design tokens are the only way to express style (INV-18). Each client maps them itself. */
export const SpaceToken = z.enum(['none', 'xs', 'sm', 'md', 'lg', 'xl']);
export const ColorToken = z.enum([
  'default',
  'muted',
  'primary',
  'success',
  'warning',
  'danger',
  'inverse',
]);
export const TypographyToken = z.enum(['display', 'title', 'body', 'label', 'caption']);
export const DirectionToken = z.enum(['vertical', 'horizontal']);
export const AlignToken = z.enum(['start', 'center', 'end', 'stretch']);
export const AspectToken = z.enum(['square', 'wide', 'banner']);
export const EmphasisToken = z.enum(['primary', 'secondary', 'tertiary']);

export type SpaceToken = z.infer<typeof SpaceToken>;
export type ColorToken = z.infer<typeof ColorToken>;
export type TypographyToken = z.infer<typeof TypographyToken>;
export type DirectionToken = z.infer<typeof DirectionToken>;
export type AlignToken = z.infer<typeof AlignToken>;
export type AspectToken = z.infer<typeof AspectToken>;
export type EmphasisToken = z.infer<typeof EmphasisToken>;
