import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { SCHEDULE_QUEUE } from '../../shared/redis.js';
import { StaleSchedulers } from './stale-schedulers.js';

@Module({
  imports: [DiscoveryModule, BullModule.registerQueue({ name: SCHEDULE_QUEUE })],
  providers: [StaleSchedulers],
})
export class SchedulesModule {}
