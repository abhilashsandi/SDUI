import { z } from 'zod';
import { ENDPOINTS, ROUTES } from './allowlists.js';
import { StateRef } from './state.js';
import { ColorToken } from './tokens.js';
import { ExternalUrl } from './url.js';

/*
 * Actions use json-render's binding shape: `{ "action": name, "params": {...} }`, with
 * `onSuccess` and `onError` to run one more action after it. The set is closed (INV-5): seven
 * names, strict objects, and only `callApi` params may read state (`$state`).
 */
export const Route = z.enum(ROUTES);
export const Endpoint = z.enum(ENDPOINTS);

const Scalar = z.union([z.string(), z.number(), z.boolean()]);

const NoParams = z.strictObject({}).optional();

const BASIC_PARAMS = {
  navigate: z.strictObject({ route: Route, params: z.record(z.string(), z.string()).optional() }),
  openUrl: z.strictObject({ url: ExternalUrl }),
  track: z.strictObject({
    event: z.string().min(1),
    properties: z.record(z.string(), Scalar).optional(),
  }),
  reload: NoParams,
  toast: z.strictObject({ message: z.string().min(1), color: ColorToken.optional() }),
  dismiss: NoParams,
};

/** The six basic actions, each with `extra` fields. */
function basicActions<E extends z.ZodRawShape>(extra: E) {
  const action = <A extends keyof typeof BASIC_PARAMS>(name: A) =>
    z.strictObject({ action: z.literal(name), params: BASIC_PARAMS[name], ...extra });
  return z.discriminatedUnion('action', [
    action('navigate'),
    action('openUrl'),
    action('track'),
    action('reload'),
    action('toast'),
    action('dismiss'),
  ]);
}

/** A basic action with nothing after it. */
const SingleAction = basicActions({});

/** A basic action, optionally followed by one more (`onSuccess`). */
export const BasicAction = basicActions({ onSuccess: SingleAction.optional() });

const CallApiParams = z.strictObject({
  endpoint: Endpoint,
  /** Field errors from the backend go to `/formErrors/<formId>/<field>` in state. */
  formId: z.string().regex(/^[A-Za-z0-9_-]+$/).optional(),
  body: z.record(z.string(), z.union([Scalar, StateRef])).optional(),
});

const CallApi = z.strictObject({
  action: z.literal('callApi'),
  params: CallApiParams,
  onSuccess: BasicAction.optional(),
  /** Required: a failed call must tell the user something. */
  onError: BasicAction,
});

export const Action = z.union([BasicAction, CallApi]);

/** What an event runs: one action, or up to four in order. */
export const ActionList = z.union([Action, z.array(Action).min(1).max(4)]);

export const ACTION_NAMES = [
  ...SingleAction.options.map((option) => option.shape.action.value),
  'callApi' as const,
];

/** The params schema of each action, for checking params on their own. */
export const ACTION_PARAMS: Record<ActionName, z.ZodType> = { ...BASIC_PARAMS, callApi: CallApiParams };

export type Route = z.infer<typeof Route>;
export type Endpoint = z.infer<typeof Endpoint>;
export type BasicAction = z.infer<typeof BasicAction>;
export type Action = z.infer<typeof Action>;
export type ActionList = z.infer<typeof ActionList>;
export type ActionName = Action['action'];
/** The params of one action, after json-render has filled in `$state`. */
export type ActionParams<N extends ActionName> = Extract<Action, { action: N }>['params'];
