import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from '../../src/app.module';
import { JobsService } from '../../src/jobs/jobs.service';

export async function makeHarness() {
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter(), { logger: false });
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return {
    inject: (opts: any) => app.inject(opts) as Promise<{ statusCode: number; json(): any }>,
    db: app.get('DB') as any,
    runJob: (name: string, payload: unknown) => app.get(JobsService).run(name, payload) as Promise<any>,
  };
}
