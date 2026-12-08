import type { CapsManifest } from '@sdui/schema/caps';
import type { RequestIdVariables } from 'hono/request-id';
import type { Segment } from './auth/jwt.js';

export type AppEnv = {
  Variables: RequestIdVariables & { userId: string; segment: Segment; caps: CapsManifest };
};
