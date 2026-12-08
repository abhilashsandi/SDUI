import { z } from 'zod';

/** Body of a 422 from `POST /v1/actions/:endpointId`: one message per field name. */
export const FieldErrorsResponse = z.object({
  fieldErrors: z.record(z.string(), z.string()),
});

export type FieldErrorsResponse = z.infer<typeof FieldErrorsResponse>;
