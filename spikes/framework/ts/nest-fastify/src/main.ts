import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { HttpAdapterHost, NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from './app.module.js';
import { AllExceptionsFilter, validationExceptionFactory } from './filter.js';

const app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter({ logger: false }), { logger: false });
app.useGlobalFilters(new AllExceptionsFilter(app.get(HttpAdapterHost)));
app.useGlobalPipes(new ValidationPipe({ exceptionFactory: validationExceptionFactory }));
await app.listen(Number(process.env.PORT ?? 3000), '127.0.0.1');
