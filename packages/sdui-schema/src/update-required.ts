import { z } from 'zod';

/**
 * Sent in place of a screen when the client cannot render a critical part of it (INV-7).
 * Clients ask for an update and must not keep it as a last-good screen.
 */
export const UpdateRequired = z.object({
  schemaVersion: z.int().positive(),
  status: z.literal('update_required'),
  screenId: z.string().min(1),
});

export type UpdateRequired = z.infer<typeof UpdateRequired>;
