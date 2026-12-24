import type { Job } from 'bullmq';

export type JobDef = { queue: string; name: string; every?: number; handle(job: Job): Promise<void> };
