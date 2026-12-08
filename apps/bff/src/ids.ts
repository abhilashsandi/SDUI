import { z } from 'zod';

/** Ids go into upstream paths and node ids, so only a safe alphabet is accepted. */
export const SafeId = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
