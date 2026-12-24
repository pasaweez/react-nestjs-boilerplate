import { z } from 'zod';

/** api user id. Branded so a task id or endpoint id cannot be passed where a user id goes. */
export const userId = z.string().min(1).brand<'UserId'>();
export type UserId = z.output<typeof userId>;
