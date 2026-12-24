import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { SCHEDULE_QUEUE } from '../../shared/redis.js';
import { ExampleProcessor } from './example.processor.js';
import { ExampleScheduler } from './example.scheduler.js';

@Module({
  imports: [BullModule.registerQueue({ name: SCHEDULE_QUEUE })],
  providers: [ExampleProcessor, ExampleScheduler],
})
export class ExampleModule {}
