import { z } from 'zod';
import { ActionList } from './actions.js';
import { COMPONENT_TYPES } from './catalog.js';
import { rejectProtoKeys } from './proto-key.js';
import { validateProps } from './validate-props.js';

const ElementName = z.string().min(1);

/** Events name an intent, never a DOM event (INV-2). */
export const ElementEvents = z.strictObject({
  press: ActionList.optional(),
  submit: ActionList.optional(),
});

/**
 * One entry of `spec.elements`, in json-render's shape. Its name in `elements` is its id.
 * json-render's `visible`, `repeat` and `watch` are not allowed.
 */
export const ScreenElementShape = z
  .strictObject({
    type: z.enum(COMPONENT_TYPES),
    props: z.record(z.string(), z.unknown()),
    children: z.array(ElementName).optional(),
    on: ElementEvents.optional(),
  })
  .superRefine((element, ctx) => {
    const result = validateProps(element.type, element.props);
    if (result.success) return;
    for (const issue of result.error.issues) {
      ctx.addIssue({ code: 'custom', path: ['props', ...issue.path], message: issue.message });
    }
  });

export const ScreenElement = rejectProtoKeys(ScreenElementShape);

export type ScreenElement = z.infer<typeof ScreenElementShape>;
