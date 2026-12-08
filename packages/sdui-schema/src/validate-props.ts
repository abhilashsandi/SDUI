import { z } from 'zod';
import { catalog, isComponentType } from './catalog.js';

export type PropsResult =
  | { success: true; data: Record<string, unknown> }
  | { success: false; error: z.ZodError };

/** Validates one node's props against the catalog. Never throws. */
export function validateProps(type: string, props: unknown): PropsResult {
  if (!isComponentType(type)) {
    const error = new z.ZodError([
      { code: 'custom', path: [], message: `unknown component type "${type}"`, input: type },
    ]);
    return { success: false, error };
  }
  return catalog[type].safeParse(props);
}
