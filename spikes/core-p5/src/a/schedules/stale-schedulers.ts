import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, OnApplicationBootstrap } from '@nestjs/common';
import { DiscoveryService } from '@nestjs/core';
import { Queue } from 'bullmq';
import { SCHEDULE_QUEUE } from '../../shared/redis.js';

@Injectable()
export class StaleSchedulers implements OnApplicationBootstrap {
  constructor(
    @InjectQueue(SCHEDULE_QUEUE) private readonly queue: Queue,
    private readonly discovery: DiscoveryService,
  ) {}

  async onApplicationBootstrap() {
    const defined = new Set(
      this.discovery.getProviders().flatMap((w) => w.instance?.schedulerIds ?? []),
    );
    for (const s of await this.queue.getJobSchedulers()) {
      if (!defined.has(s.key)) await this.queue.removeJobScheduler(s.key);
    }
  }
}
