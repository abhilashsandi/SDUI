import { createOffersClient, createProfileClient } from '@sdui/java-clients';
import { Agent, fetch as undiciFetch } from 'undici';

export type Fetcher = (request: Request) => Promise<Response>;

export interface UpstreamOptions {
  offersUrl: string;
  profileUrl: string;
  timeoutMs: number;
  fetcher?: Fetcher;
}

/** Keep-alive connections to the Java services, shared by all requests. */
export function createPooledFetcher(): Fetcher {
  const dispatcher = new Agent({ connections: 128, keepAliveTimeout: 10_000 });
  return async (request) => {
    // undici's fetch does not accept the built-in Request class, so pass its parts.
    const body = request.body ? await request.arrayBuffer() : undefined;
    const response = await undiciFetch(request.url, {
      method: request.method,
      headers: [...request.headers],
      signal: request.signal,
      dispatcher,
      ...(body && { body }),
    });
    return response as unknown as Response;
  };
}

export type ServiceName = 'offers' | 'profile';

/** `?fail=1` and `?lat=<ms>` for the mock services. Used only by the dev tools. */
export type Chaos = Partial<Record<ServiceName, { fail?: boolean; latencyMs?: number }>>;

function withChaos(send: Fetcher, chaos: Chaos[ServiceName]): Fetcher {
  if (!chaos) return send;
  return (request) => {
    const url = new URL(request.url);
    if (chaos.fail) url.searchParams.set('fail', '1');
    if (chaos.latencyMs !== undefined) url.searchParams.set('lat', String(chaos.latencyMs));
    return send(new Request(url, request));
  };
}

export function createUpstream(options: UpstreamOptions) {
  const send = options.fetcher ?? createPooledFetcher();
  // The upper bound for every call; section loaders pass a signal that may fire sooner.
  const timed: Fetcher = (request) => {
    const limit = AbortSignal.timeout(options.timeoutMs);
    return send(new Request(request, { signal: AbortSignal.any([request.signal, limit]) }));
  };

  function clients(chaos: Chaos) {
    return {
      offers: createOffersClient({
        baseUrl: options.offersUrl,
        fetch: withChaos(timed, chaos.offers),
      }),
      profile: createProfileClient({
        baseUrl: options.profileUrl,
        fetch: withChaos(timed, chaos.profile),
      }),
    };
  }

  return { ...clients({}), withChaos: clients };
}

export type ChaosUpstream = ReturnType<typeof createUpstream>;
export type Upstream = Pick<ChaosUpstream, ServiceName>;
