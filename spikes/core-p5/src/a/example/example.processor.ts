import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { SCHEDULE_QUEUE } from '../../shared/redis.js';

@Processor(SCHEDULE_QUEUE)
export class ExampleProcessor extends WorkerHost {
  async process(job: Job): Promise<void> {
    console.log(`fired ExampleProcessor ${job.name}`);
  }
}
