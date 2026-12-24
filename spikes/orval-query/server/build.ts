import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule, pipe, standardSchemaConverter } from './app.js';

export async function buildApp(logger = false) {
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter(), { logger: logger ? ['error', 'warn'] : false });
  app.useGlobalPipes(pipe());
  return app;
}
export function buildDoc(app: NestFastifyApplication) {
  const cfg = new DocumentBuilder()
    .setTitle('Weather Watch API').setVersion('0.1.0').setDescription('Watch areas and air-quality stations.')
    .addServer(process.env.SERVER_URL ?? 'http://127.0.0.1:57100').addTag('areas', 'Watch areas').addTag('stations', 'Public stations')
    .addBearerAuth().setOpenAPIVersion('3.1.0').build();
  return SwaggerModule.createDocument(app, cfg, { standardSchemaConverter });
}
