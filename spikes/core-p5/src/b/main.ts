import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import { setTimeout as sleep } from 'node:timers/promises';
import { connection } from '../shared/redis.js';
import { AppModule } from './app.module.js';
import { jobs } from './jobs.js';
import { startJobs } from './runner.js';

const app = await NestFactory.create(AppModule, new FastifyAdapter());
await app.listen(0, '127.0.0.1');
console.log('listening');
const stop = await startJobs(jobs, connection);
await sleep(Number(process.env.RUN_MS ?? 2000));
await stop();
await app.close();
console.log('closed');
