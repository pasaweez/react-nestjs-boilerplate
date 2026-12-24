/**
 * One function builds the api app for every entry: `main.ts` (serve), `spec.ts` (spec generation),
 * and integration tests. The module list is plain data: core modules + `examples.modules`.
 *
 * Connection rule (makes spec generation work without Redis or SQLite):
 *   no provider opens a connection in a constructor or an async factory. `createDb` is lazy,
 *   ioredis uses `lazyConnect: true`, BullMQ queues are created on first use and workers start in
 *   `onApplicationBootstrap`. Shutdown calls `quit()` only on a client whose status is not 'wait'.
 *   `spec.ts` never calls `app.init()`, so no lifecycle hook runs.
 */
import { Module, type DynamicModule } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { NestFactory } from '@nestjs/core';
import { AuthModule } from './auth/auth.module.js';
import { SessionGuard } from './auth/session.guard.js';
import { HttpExceptionFilter } from '@repo/nest-common';
import type { Config } from './config.js';
import { DbModule } from './db/db.module.js';
import { examples } from './examples.js';
import { HealthModule } from './health/health.module.js';
import { InternalModule } from './internal/internal.module.js';
import { JobsModule } from './jobs/jobs.module.js';
import type { JobDef } from './jobs/jobs.js';
import { LiveModule, livePush } from './live/live.module.js';
import { OutboxModule } from './outbox/outbox.module.js';
import { relayOutboxEvents } from './outbox/outbox.jobs.js';
import { RedisModule } from './redis/redis.module.js';
import { ThrottleModule } from './throttle/throttle.module.js';
import { WebhookEndpointsModule } from './webhook-endpoints/webhook-endpoints.module.js';
import { WebhooksInModule } from './webhooks-in/webhooks-in.module.js';

/** Core jobs, as data. Example jobs come from the manifest. */
export const coreJobs: readonly JobDef[] = [relayOutboxEvents, livePush];

@Module({})
class AppModule {
  static forRoot(config: Config): DynamicModule {
    return {
      module: AppModule,
      imports: [
        // Global infrastructure: CONFIG, DB, REDIS tokens
        DbModule.forRoot(config),
        RedisModule.forRoot(config),
        AuthModule.forRoot(config),
        ThrottleModule,
        OutboxModule,
        LiveModule,
        WebhooksInModule,
        WebhookEndpointsModule,
        InternalModule,
        HealthModule,
        JobsModule.forRoot([...coreJobs, ...examples.jobs]),
        ...examples.modules,
      ],
      providers: [
        { provide: APP_GUARD, useClass: SessionGuard },
        { provide: APP_FILTER, useClass: HttpExceptionFilter },
      ],
    };
  }
}

export async function buildApp(config: Config): Promise<NestFastifyApplication> {
  const adapter = new FastifyAdapter({ bodyLimit: 65_536, trustProxy: config.TRUST_PROXY });
  // P3: per-route cap through onRoute, before create. Example routes register their caps via
  // `routeBodyLimits` exported from the inbound-webhook helper (core); test asserts the 413.
  adapter.getInstance().addHook('onRoute', (_r) => {
    // if (routeBodyLimits.has(r.url)) r.bodyLimit = routeBodyLimits.get(r.url)
  });
  // P3: rawBody true with the default body parser. `bodyParser: false` silently disables rawBody.
  return NestFactory.create<NestFastifyApplication>(AppModule.forRoot(config), adapter, {
    rawBody: true,
    bufferLogs: true,
    abortOnError: false,
  });
}
