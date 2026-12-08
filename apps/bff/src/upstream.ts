import { createOffersClient, createProfileClient } from '@sdui/java-clients';
import { Agent, type Dispatcher } from 'undici';

export type Fetcher = (request: Request) => Promise<Response>;

export interface UpstreamOptions {
  offersUrl: string;
  profileUrl: string;
  timeoutMs: number;
  fetcher?: Fetcher;
}

/** A `Response` with one of these may not have a body. */
const EMPTY_STATUSES = new Set([204, 205, 304]);

export interface PoolOptions {
  /** Open connections per origin. At 500 requests/s and 80 ms, about 40 are busy per service. */
  connections?: number;
}

/** Keep-alive connections to the Java services, shared by all requests. */
export function createPooledFetcher({ connections = 256 }: PoolOptions = {}) {
  // Idle connections are dropped before the services drop them, so no request meets a closed one.
  const dispatcher = new Agent({ connections, keepAliveTimeout: 10_000 });
  // The dispatcher's own `request` skips the WHATWG fetch layer, which costs more CPU per call. It
  // follows no redirects and decompresses nothing, so ask for plain bodies.
  const send: Fetcher = async (request) => {
    const url = new URL(request.url);
    const headers = Object.fromEntries(request.headers);
    headers['accept-encoding'] = 'identity';
    const answer = await dispatcher.request({
      origin: url.origin,
      path: `${url.pathname}${url.search}`,
      method: request.method as Dispatcher.HttpMethod,
      headers,
      body: request.body ? Buffer.from(await request.arrayBuffer()) : null,
      signal: request.signal,
    });
    const payload = await answer.body.arrayBuffer();
    // The Java contracts are JSON, so the type is the only header the clients read.
    const type = answer.headers['content-type'];
    return new Response(EMPTY_STATUSES.has(answer.statusCode) ? null : payload, {
      status: answer.statusCode,
      headers: typeof type === 'string' ? { 'content-type': type } : {},
    });
  };
  return Object.assign(send, { close: () => dispatcher.close() });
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
