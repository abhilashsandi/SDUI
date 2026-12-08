import { tmpdir } from 'node:os';
import { join } from 'node:path';

/* Own ports, so a running `pnpm dev` or Compose stack is neither used nor disturbed. */
export const WEB_PORT = 3300;
/** The same web build, started with the developer panel turned on. */
export const PANEL_WEB_PORT = 3301;
export const BFF_PORT = 4300;
export const MOCKS_PORT = 4310;

/** A throwaway copy of the seed content, which the test edits. */
export const KV_FILE = join(tmpdir(), 'sdui-e2e-screens.json');
export const FLAGS_FILE = join(tmpdir(), 'sdui-e2e-flags.json');
