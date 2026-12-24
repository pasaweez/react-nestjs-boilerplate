import { SCHEDULE_QUEUE } from '../shared/redis.js';
import type { JobDef } from './job-def.js';

export const exampleTick: JobDef = {
  queue: SCHEDULE_QUEUE,
  name: 'example-tick',
  every: 500,
  async handle(job) {
    console.log(`fired JobDef ${job.name}`);
  },
};
