import 'reflect-metadata';
import { BullModule, InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Job, Queue } from 'bullmq';
import { setTimeout as sleep } from 'node:timers/promises';
import { connection } from '../shared/redis.js';

const seen: Record<string, number> = {};
const hit = (p: string, job: Job) => (seen[`${p}<-${job.name}`] = (seen[`${p}<-${job.name}`] ?? 0) + 1);

@Processor('api-schedules')
class AProcessor extends WorkerHost {
  async process(job: Job) { hit('AProcessor', job); }
}
@Processor('api-schedules')
class BProcessor extends WorkerHost {
  async process(job: Job) { hit('BProcessor', job); }
}
@Module({
  imports: [BullModule.forRoot({ connection }), BullModule.registerQueue({ name: 'api-schedules' })],
  providers: [AProcessor, BProcessor],
})
class M {}

const app = await NestFactory.createApplicationContext(M, { logger: false });
const q = app.get<Queue>('BullQueue_api-schedules');
await q.addBulk(Array.from({ length: 200 }, (_, i) => ({ name: i % 2 ? 'job-a' : 'job-b', data: {} })));
await sleep(2000);
console.log(JSON.stringify(seen));
await app.close();
