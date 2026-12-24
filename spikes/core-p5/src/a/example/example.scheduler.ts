import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, OnApplicationBootstrap } from '@nestjs/common';
import { Queue } from 'bullmq';
import { SCHEDULE_QUEUE } from '../../shared/redis.js';

@Injectable()
export class ExampleScheduler implements OnApplicationBootstrap {
  readonly schedulerIds = ['example-tick'];

  constructor(@InjectQueue(SCHEDULE_QUEUE) private readonly queue: Queue) {}

  async onApplicationBootstrap() {
    await this.queue.upsertJobScheduler('example-tick', { every: 500 }, { name: 'example-tick' });
  }
}
