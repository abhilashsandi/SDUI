import { z } from 'zod';
import { ScreenElementShape } from './element.js';
import { graphIssues } from './graph.js';
import { rejectProtoKeys } from './proto-key.js';
import { ScreenState } from './state.js';

export const ScreenSource = z.enum(['template', 'llm', 'fallback']);
export const Presentation = z.enum(['screen', 'modal', 'sheet']);

/** What the BFF adds around a spec: which screen, which version, how long to keep it. */
const metaShape = {
  schemaVersion: z.int().positive(),
  screenId: z.string().min(1),
  rev: z.string().min(1),
  maxAgeSec: z.int().nonnegative(),
};

/**
 * A json-render spec, unchanged: `root`, `elements` and `state`. Strict, for server output:
 * known types, valid props and a sound tree.
 */
export const ScreenSpec = z
  .strictObject({
    root: z.string().min(1),
    elements: z.record(z.string(), ScreenElementShape),
    state: ScreenState.optional(),
  })
  .superRefine((spec, ctx) => {
    for (const issue of graphIssues(spec.root, spec.elements)) {
      ctx.addIssue({ code: 'custom', ...issue });
    }
  });

/** What `GET /v1/screens/:id` returns: metadata, and the screen itself in `spec`. */
export const Screen = rejectProtoKeys(
  z.strictObject({
    ...metaShape,
    source: ScreenSource,
    presentation: Presentation,
    spec: ScreenSpec,
  }),
);

/**
 * Lenient form, for clients: unknown types, props, events and enum values pass, so a client
 * can skip what it does not know element by element (check each with `validateProps` and
 * `Action`).
 */
export const ScreenEnvelope = z.object({
  ...metaShape,
  source: z.string(),
  presentation: z.string(),
  spec: z.object({
    root: z.string().min(1),
    elements: z.record(
      z.string(),
      z.object({
        type: z.string().min(1),
        props: z.record(z.string(), z.unknown()),
        children: z.array(z.string()).optional(),
        on: z.record(z.string(), z.unknown()).optional(),
      }),
    ),
    state: z.record(z.string(), z.unknown()).optional(),
  }),
});

export type ScreenSource = z.infer<typeof ScreenSource>;
export type Presentation = z.infer<typeof Presentation>;
export type ScreenSpec = z.infer<typeof ScreenSpec>;
export type Screen = z.infer<typeof Screen>;
export type ScreenEnvelope = z.infer<typeof ScreenEnvelope>;
export type EnvelopeSpec = ScreenEnvelope['spec'];
export type EnvelopeElement = EnvelopeSpec['elements'][string];
