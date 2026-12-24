import { NestFactory } from '@nestjs/core';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { setTimeout as sleep } from 'node:timers/promises';

const t0 = performance.now();
export const mark = (m: string) => console.log(`[mark] ${m} @${Math.round(performance.now() - t0)}ms`);

export async function runSpec(AppModule: any) {
  process.on('exit', (code) => mark(`exit code=${code}`));
  mark('start');
  const app = await NestFactory.create(AppModule, new FastifyAdapter());
  mark('created');
  if (process.env.INIT === '1') {
    await app.init();
    mark('init done');
  }
  const doc = SwaggerModule.createDocument(app, new DocumentBuilder().build());
  mark(`document paths=${Object.keys(doc.paths).join(',')}`);
  if (process.env.PAUSE) await sleep(Number(process.env.PAUSE));
  await app.close();
  mark('closed');
}
