import 'reflect-metadata';
import { Module, type DynamicModule } from '@nestjs/common';
import { APP_GUARD, NestFactory } from '@nestjs/core';
import { InternalTokenGuard, logRequests } from '@repo/nest-common';
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from '@nestjs/platform-fastify';
import type { Config } from './config.ts';
import { EndpointsModule } from './endpoints/endpoints.module.ts';
import { HealthController } from './health/health.controller.ts';

@Module({})
export class AppModule {
  static forRoot(config: Config): DynamicModule {
    return {
      module: AppModule,
      imports: [EndpointsModule.forRoot(config.EVENTS_DATABASE_URL)],
      controllers: [HealthController],
      providers: [
        {
          provide: APP_GUARD,
          useFactory: () => new InternalTokenGuard(config.INTERNAL_TOKEN),
        },
      ],
    };
  }
}

export function createApp(
  config: Config,
  adapter = new FastifyAdapter(),
): Promise<NestFastifyApplication> {
  logRequests(adapter.getInstance(), { trustId: true });
  return NestFactory.create<NestFastifyApplication>(
    AppModule.forRoot(config),
    adapter,
    { abortOnError: false },
  );
}
