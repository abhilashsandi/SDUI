import { z } from 'zod';

const HttpUrl = z.url({ protocol: /^https?$/ });

const Config = z.object({
  /** How this server reaches the BFF. */
  BFF_URL: HttpUrl.default('http://localhost:4000'),
  /** How the browser reaches the BFF. */
  BFF_PUBLIC_URL: HttpUrl.default('http://localhost:4000'),
  /** Shows the developer panel under each screen. On by default under `next dev` only. */
  SDUI_DEV_PANEL: z.enum(['true', 'false']).optional(),
});

/** Server only, read at request time so one build runs anywhere. */
export function serverConfig(
  source: Record<string, string | undefined> = process.env,
  // Written out in full, so the build fixes it: a production build stays one whatever
  // NODE_ENV the server is later started with.
  developmentBuild = process.env.NODE_ENV === 'development',
) {
  const env = Config.parse(source);
  return {
    bffUrl: env.BFF_URL,
    publicBffUrl: env.BFF_PUBLIC_URL,
    devPanel: env.SDUI_DEV_PANEL ? env.SDUI_DEV_PANEL === 'true' : developmentBuild,
  };
}
