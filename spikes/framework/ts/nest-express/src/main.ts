import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { HttpAdapterHost, NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { AllExceptionsFilter, validationExceptionFactory } from './filter.js';

const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: false });
app.useGlobalFilters(new AllExceptionsFilter(app.get(HttpAdapterHost)));
app.useGlobalPipes(new ValidationPipe({ exceptionFactory: validationExceptionFactory }));
app.disable('x-powered-by');
await app.listen(Number(process.env.PORT ?? 3000), '127.0.0.1');
