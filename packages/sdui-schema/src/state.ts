import { z } from 'zod';

const FORBIDDEN = new Set(['__proto__', 'prototype', 'constructor']);

/**
 * A place in the screen's `state`, as a JSON Pointer: `/profile/displayName`. Only plain names,
 * so a pointer cannot reach an object prototype.
 */
export const StatePath = z
  .string()
  .regex(/^(\/[A-Za-z0-9_-]+)+$/, 'must look like /form/field')
  .refine(
    (path) => !path.split('/').some((part) => FORBIDDEN.has(part)),
    'must not name a prototype property',
  );

/** json-render reads the value at the path: `{ "$state": "/profile/displayName" }`. */
export const StateRef = z.strictObject({ $state: StatePath });

/** json-render reads the value and lets the component write it: a text field's `value`. */
export const BindStateRef = z.strictObject({ $bindState: StatePath });

/** Values a screen starts with. Components read and write them through the refs above. */
export const ScreenState = z.record(z.string(), z.unknown());

export type StatePath = z.infer<typeof StatePath>;
export type StateRef = z.infer<typeof StateRef>;
export type BindStateRef = z.infer<typeof BindStateRef>;
export type ScreenState = z.infer<typeof ScreenState>;
