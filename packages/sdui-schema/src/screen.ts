import { z } from 'zod';
import { graphIssues } from './graph.js';
import { NodeShape } from './node.js';
import { rejectProtoKeys } from './proto-key.js';

export const ScreenSource = z.enum(['template', 'llm', 'fallback']);
export const Presentation = z.enum(['screen', 'modal', 'sheet']);

const screenShape = {
  schemaVersion: z.int().positive(),
  screenId: z.string().min(1),
  rev: z.string().min(1),
  root: z.string().min(1),
  maxAgeSec: z.int().nonnegative(),
};

/** Strict form, for server output: known types, valid props and a sound graph. */
export const Screen = rejectProtoKeys(
  z
    .strictObject({
      ...screenShape,
      source: ScreenSource,
      presentation: Presentation,
      elements: z.record(z.string(), NodeShape),
    })
    .superRefine((screen, ctx) => {
      for (const issue of graphIssues(screen.root, screen.elements)) {
        ctx.addIssue({ code: 'custom', ...issue });
      }
    }),
);

/**
 * Lenient form, for clients: unknown types, props, events and enum values pass, so a client
 * can fall back or skip node by node (check each with `validateProps` and `Action`).
 */
export const ScreenEnvelope = z.object({
  ...screenShape,
  source: z.string(),
  presentation: z.string(),
  elements: z.record(
    z.string(),
    z.object({
      id: z.string().min(1),
      type: z.string().min(1),
      props: z.record(z.string(), z.unknown()),
      children: z.array(z.string()).optional(),
      on: z.record(z.string(), z.unknown()).optional(),
      fallback: z.string().optional(),
      critical: z.boolean().optional(),
    }),
  ),
});

export type ScreenSource = z.infer<typeof ScreenSource>;
export type Presentation = z.infer<typeof Presentation>;
export type Screen = z.infer<typeof Screen>;
export type ScreenEnvelope = z.infer<typeof ScreenEnvelope>;
