import type { DynamicModule } from '@nestjs/common';
import type { JobDef } from './jobs/jobs.ts';

/** What the examples plug into api. Core reads only this shape. */
export interface ApiExamples {
  readonly modules: NonNullable<DynamicModule['imports']>;
  readonly jobs: readonly JobDef[];
}

export const noExamples: ApiExamples = { modules: [], jobs: [] };
