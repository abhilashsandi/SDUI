import type { ColorToken, SpaceToken } from '@sdui/schema';

/** Tokens become CSS variables, defined in styles.css (INV-18). */
export const space = (token: SpaceToken | undefined) =>
  token === undefined ? undefined : `var(--sdui-space-${token})`;

export const color = (token: ColorToken | undefined) =>
  token === undefined ? undefined : `var(--sdui-color-${token})`;
