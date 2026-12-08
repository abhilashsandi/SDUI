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

export function createUpstream(options: UpstreamOptions) {
  const send = options.fetcher ?? createPooledFetcher();
  const fetch: Fetcher = (request) =>
    send(new Request(request, { signal: AbortSignal.timeout(options.timeoutMs) }));

  return {
    offers: createOffersClient({ baseUrl: options.offersUrl, fetch }),
    profile: createProfileClient({ baseUrl: options.profileUrl, fetch }),
  };
}

export type Upstream = ReturnType<typeof createUpstream>;
