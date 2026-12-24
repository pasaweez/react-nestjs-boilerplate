import { z } from 'zod';

/** An OAuth client the user gave consent to. */
export const connectedAppSchema = z.object({
  /** The consent id. */
  id: z.string(),
  name: z.string(),
  scopes: z.array(z.string()),
  grantedAt: z.iso.datetime(),
});
export type ConnectedApp = z.infer<typeof connectedAppSchema>;
