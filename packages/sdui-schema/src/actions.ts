import { z } from 'zod';
import { ENDPOINTS, ROUTES } from './allowlists.js';
import { ColorToken } from './tokens.js';
import { ExternalUrl } from './url.js';

/*
 * The action set is closed and non-recursive (INV-5): eight types, strict objects,
 * and only basic actions may appear inside `sequence`, `onSuccess` and `onError`.
 * Values are resolved literals, never expressions (INV-3).
 */
export const Route = z.enum(ROUTES);
export const Endpoint = z.enum(ENDPOINTS);

const Scalar = z.union([z.string(), z.number(), z.boolean()]);

const Navigate = z.strictObject({
  type: z.literal('navigate'),
  route: Route,
  params: z.record(z.string(), z.string()).optional(),
});
const OpenUrl = z.strictObject({ type: z.literal('openUrl'), url: ExternalUrl });
const Track = z.strictObject({
  type: z.literal('track'),
  event: z.string().min(1),
  properties: z.record(z.string(), Scalar).optional(),
});
const Reload = z.strictObject({ type: z.literal('reload') });
const Toast = z.strictObject({
  type: z.literal('toast'),
  message: z.string().min(1),
  color: ColorToken.optional(),
});
const Dismiss = z.strictObject({ type: z.literal('dismiss') });

const basicOptions = [Navigate, OpenUrl, Track, Reload, Toast, Dismiss] as const;

export const BasicAction = z.discriminatedUnion('type', basicOptions);

const BasicActionList = z.array(BasicAction).min(1).max(4);

const CallApi = z.strictObject({
  type: z.literal('callApi'),
  endpoint: Endpoint,
  payload: z.record(z.string(), Scalar).optional(),
  formId: z.string().min(1).optional(),
  onSuccess: BasicActionList.optional(),
  onError: BasicActionList.optional(),
});
const Sequence = z.strictObject({ type: z.literal('sequence'), actions: BasicActionList });

export const Action = z.discriminatedUnion('type', [...basicOptions, CallApi, Sequence]);

export type Route = z.infer<typeof Route>;
export type Endpoint = z.infer<typeof Endpoint>;
export type BasicAction = z.infer<typeof BasicAction>;
export type Action = z.infer<typeof Action>;
