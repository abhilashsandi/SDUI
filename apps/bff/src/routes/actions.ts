import { Endpoint, type FieldErrorsResponse } from '@sdui/schema';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import type { Logger } from 'pino';
import { z } from 'zod';
import { SafeId } from '../ids.js';
import { DISPLAY_NAME_MAX, ProfileResponse } from '../loaders/profile.js';
import type { Upstream } from '../upstream.js';
import type { AppEnv } from '../variables.js';

type Outcome = 'ok' | 'not_found';

interface Handler<T> {
  payload: z.ZodType<T>;
  /** Calls Java. Throws when the service fails or answers something unexpected. */
  run(upstream: Upstream, userId: string, payload: T): Promise<Outcome>;
}

const handler = <T>(definition: Handler<T>) => definition;

const required = (issue: { input?: unknown }) =>
  issue.input === undefined ? 'Required' : 'Must be text';

const Claim = z.object({ status: z.literal('claimed') });

function outcome(response: Response, data: unknown, schema: z.ZodType): Outcome {
  if (response.status === 404) return 'not_found';
  if (!response.ok) throw new Error(`upstream answered ${response.status}`);
  schema.parse(data);
  return 'ok';
}

/** The allowlist (INV-11): one entry per endpoint in the contract, and nothing else. */
const handlers = {
  'offers.claim': handler({
    payload: z.strictObject({ offerId: SafeId }),
    async run(upstream, userId, { offerId }) {
      const { data, response } = await upstream.offers.POST('/offers/{offerId}/claim', {
        params: { path: { offerId } },
        body: { userId },
      });
      return outcome(response, data, Claim);
    },
  }),
  'profile.update': handler({
    payload: z.strictObject({
      displayName: z
        .string({ error: required })
        .trim()
        .min(1, 'Required')
        .max(DISPLAY_NAME_MAX, `Must be at most ${DISPLAY_NAME_MAX} characters`),
    }),
    async run(upstream, userId, body) {
      const { data, response } = await upstream.profile.PATCH('/profiles/{userId}', {
        params: { path: { userId } },
        body,
      });
      return outcome(response, data, ProfileResponse);
    },
  }),
} satisfies Record<Endpoint, unknown>;

function fieldErrors(error: z.ZodError): FieldErrorsResponse {
  const errors = new Map<string, string>();
  for (const issue of error.issues) {
    const unknown = issue.code === 'unrecognized_keys';
    for (const name of unknown ? issue.keys : [String(issue.path[0])]) {
      if (!errors.has(name)) errors.set(name, unknown ? 'Not allowed' : issue.message);
    }
  }
  return { fieldErrors: Object.fromEntries(errors) };
}

export function actionRoutes({ upstream, logger }: { upstream: Upstream; logger: Logger }) {
  const tooLarge = bodyLimit({
    maxSize: 16 * 1024,
    onError: (c) => c.json({ error: 'payload_too_large' }, 413),
  });

  return new Hono<AppEnv>().post('/:endpointId', tooLarge, async (c) => {
    const endpoint = Endpoint.safeParse(c.req.param('endpointId'));
    if (!endpoint.success) return c.json({ error: 'not_found' }, 404);

    const body: unknown = await c.req.json().catch(() => undefined);
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
      return c.json({ error: 'invalid_body' }, 400);
    }
    const action = handlers[endpoint.data] as Handler<unknown>;
    const payload = action.payload.safeParse(body);
    if (!payload.success) return c.json(fieldErrors(payload.error), 422);

    try {
      const result = await action.run(upstream, c.get('userId'), payload.data);
      if (result === 'not_found') return c.json({ error: 'not_found' }, 404);
      return c.json({ status: 'ok' });
    } catch (err) {
      logger.error({ err, requestId: c.get('requestId'), endpoint: endpoint.data }, 'action failed');
      return c.json({ error: 'upstream_failed' }, 502);
    }
  });
}
