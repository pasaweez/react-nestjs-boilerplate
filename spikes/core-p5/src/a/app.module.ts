import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { HealthController } from '../shared/health.controller.js';
import { connection } from '../shared/redis.js';
import { ExampleModule } from './example/example.module.js';
import { SchedulesModule } from './schedules/schedules.module.js';

@Module({
  imports: [BullModule.forRoot({ connection }), SchedulesModule, ExampleModule],
  controllers: [HealthController],
})
export class AppModule {}
