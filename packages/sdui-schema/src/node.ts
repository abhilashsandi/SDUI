import { z } from 'zod';
import { Action } from './actions.js';
import { COMPONENT_TYPES } from './catalog.js';
import { rejectProtoKeys } from './proto-key.js';
import { validateProps } from './validate-props.js';

const NodeId = z.string().min(1);

/** Events name an intent, never a DOM event (INV-2). */
export const NodeEvents = z.strictObject({
  press: Action.optional(),
  submit: Action.optional(),
});

/** Internal: `Node` without the "__proto__" guard. `Screen` guards its whole input once. */
export const NodeShape = z
  .strictObject({
    id: NodeId,
    type: z.enum(COMPONENT_TYPES),
    props: z.record(z.string(), z.unknown()),
    children: z.array(NodeId).optional(),
    on: NodeEvents.optional(),
    /** Id of the element to render if this type is unsupported. */
    fallback: NodeId.optional(),
    critical: z.boolean().optional(),
  })
  .superRefine((node, ctx) => {
    const result = validateProps(node.type, node.props);
    if (result.success) return;
    for (const issue of result.error.issues) {
      ctx.addIssue({ code: 'custom', path: ['props', ...issue.path], message: issue.message });
    }
  });

export const Node = rejectProtoKeys(NodeShape);

export type Node = z.infer<typeof NodeShape>;
