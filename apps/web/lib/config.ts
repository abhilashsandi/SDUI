import { z } from 'zod';

const HttpUrl = z.url({ protocol: /^https?$/ });

const Config = z.object({
  /** How this server reaches the BFF. */
  BFF_URL: HttpUrl.default('http://localhost:4000'),
  /** How the browser reaches the BFF. */
  BFF_PUBLIC_URL: HttpUrl.default('http://localhost:4000'),
});

/** Server only, read at request time so one build runs anywhere. */
export function serverConfig(source: Record<string, string | undefined> = process.env) {
  const env = Config.parse(source);
  return { bffUrl: env.BFF_URL, publicBffUrl: env.BFF_PUBLIC_URL };
}
