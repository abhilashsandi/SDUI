import type { CallResult, ActionPayload } from '@sdui/renderer-core';
import {
  FieldErrorsResponse,
  SCHEMA_VERSION,
  ScreenEnvelope,
  UpdateRequired,
  type Endpoint,
  type Route,
} from '@sdui/schema';

export interface BffClient {
  baseUrl: string;
  capsHash: string;
  token(): string | undefined;
  /** Gets a new token after a 401. Absent on the server, which cannot store one. */
  renewToken?(): Promise<void>;
  fetcher?: typeof fetch;
  /** `no-cache` lets a browser revalidate with the ETag. Defaults to `no-store`. */
  cache?: RequestCache;
}

export class BffError extends Error {
  constructor(readonly status: number) {
    super(`BFF answered ${status}`);
  }
}

/** This build is too old to show the screen. Never a screen, so never saved as one. */
export class UpdateRequiredError extends Error {
  constructor() {
    super('this app needs an update');
  }
}

async function request(client: BffClient, path: string, init: RequestInit): Promise<Response> {
  const send = () => {
    const token = client.token();
    return (client.fetcher ?? fetch)(new URL(path, client.baseUrl), {
      ...init,
      cache: init.cache ?? 'no-store',
      signal: AbortSignal.timeout(5000),
      headers: {
        ...init.headers,
        'X-SDUI-Schema': String(SCHEMA_VERSION),
        'X-SDUI-Caps': client.capsHash,
        ...(token && { Authorization: `Bearer ${token}` }),
      },
    });
  };
  const response = await send();
  if (response.status !== 401 || !client.renewToken) return response;
  await client.renewToken();
  return send();
}

export async function fetchScreen(
  client: BffClient,
  route: Route,
  params: Record<string, string> = {},
  /** Asks for the model-arranged form of the screen. */
  generated = false,
): Promise<ScreenEnvelope> {
  const query = new URLSearchParams(params).toString();
  const screenPath = `/v1/screens/${route}${generated ? '/generated' : ''}`;
  const path = `${screenPath}${query && `?${query}`}`;
  const response = await request(client, path, { cache: client.cache });
  if (!response.ok) throw new BffError(response.status);
  const body: unknown = await response.json();
  if (UpdateRequired.safeParse(body).success) throw new UpdateRequiredError();
  return ScreenEnvelope.parse(body);
}

export async function callEndpoint(
  client: BffClient,
  endpoint: Endpoint,
  body: ActionPayload,
): Promise<CallResult> {
  const response = await request(client, `/v1/actions/${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (response.ok) return { ok: true };
  if (response.status !== 422) return { ok: false };
  const errors = FieldErrorsResponse.safeParse(await response.json());
  return errors.success ? { ok: false, fieldErrors: errors.data.fieldErrors } : { ok: false };
}
