import type { Type } from '@nestjs/common';
import type { JobDef } from './jobs/jobs.js';

/**
 * What examples add to api. Core reads only this shape, through `src/examples.ts`.
 * Event types are NOT here: they live in the @repo/schemas catalog (one list).
 * Env is NOT here: an example module calls `readEnv(shape)` from `src/config.ts` (no import cycle).
 */
export interface ApiExamples {
  /** Nest modules (controllers, providers). Imported after core modules. */
  readonly modules: readonly Type[];
  /** BullMQ consumers and timed ticks. Same table type as core jobs. */
  readonly jobs: readonly JobDef[];
}

/** Blank state. `pnpm examples:remove` rewrites `src/examples.ts` to re-export this. */
export const noExamples: ApiExamples = { modules: [], jobs: [] };
