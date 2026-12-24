import type { z } from 'zod';
import type { EventCatalogShape } from './events/define.js';

/** What examples add to the shared schemas package. Core reads only this shape. */
export interface SchemaExamples {
  readonly events: EventCatalogShape;
  readonly socketEvents: Readonly<Record<string, z.ZodType>>;
}

/** The blank state. `pnpm examples:remove` rewrites `src/examples.ts` to re-export this. */
export const noExamples = { events: {}, socketEvents: {} } as const satisfies SchemaExamples;
