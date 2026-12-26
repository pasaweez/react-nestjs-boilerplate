import 'reflect-metadata';
import {
  Inject,
  Module,
  type DynamicModule,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { APP_GUARD, NestFactory } from '@nestjs/core';
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { logRequests } from '@repo/nest-common';
import { AuthController, WellKnownController } from './auth/auth.controller.ts';
import { AUTH, createAuth } from './auth/auth.ts';
import { MeController } from './auth/me.controller.ts';
import { SessionGuard } from './auth/session.guard.ts';
import type { Config } from './config.ts';
import { ConnectedAppsController } from './connected-apps/connected-apps.controller.ts';
import { ConnectedAppsPrismaRepository } from './connected-apps/connected-apps.prisma-repository.ts';
import { CONNECTED_APPS_REPOSITORY } from './connected-apps/connected-apps.repository.ts';
import { createDb, DB, type Db } from './db/db.ts';
import { BASE_PATH, DocsController } from './docs/docs.controller.ts';
import { apiExamples } from './examples.ts';
import { HealthController } from './health/health.controller.ts';
import { ApiKeysInternalController } from './internal/api-keys.controller.ts';
import { INTERNAL_TOKEN } from './internal/internal-token.guard.ts';
import { Jobs } from './jobs/jobs.ts';
import { LiveAdapter } from './live/live.adapter.ts';
import { LiveGateway, WEB_URL } from './live/live.gateway.ts';
import { OutboxPrismaRepository } from './outbox/outbox.prisma-repository.ts';
import { OUTBOX_REPOSITORY } from './outbox/outbox.repository.ts';
import { EventsClient } from './webhook-endpoints/events-client.ts';
import { WebhookEndpointsController } from './webhook-endpoints/webhook-endpoints.controller.ts';

export { DB };

@Module({})
export class AppModule implements OnApplicationShutdown {
  private readonly db: Db;
  constructor(@Inject(DB) db: Db) {
    this.db = db;
  }

  static forRoot(
    config: Config,
    imports: DynamicModule['imports'] = [],
    authFactory = createAuth,
  ): DynamicModule {
    return {
      module: AppModule,
      // Feature modules in `imports` inject the database, the live events, and the token for
      // `/internal/*` routes.
      global: true,
      exports: [DB, INTERNAL_TOKEN, LiveGateway],
      imports: [...apiExamples.modules, ...imports],
      controllers: [
        AuthController,
        WellKnownController,
        ApiKeysInternalController,
        MeController,
        HealthController,
        WebhookEndpointsController,
        ConnectedAppsController,
        DocsController,
      ],
      providers: [
        { provide: DB, useFactory: () => createDb(config.DATABASE_URL) },
        {
          provide: AUTH,
          inject: [DB],
          useFactory: (db: Db) => authFactory(config, db),
        },
        { provide: APP_GUARD, useClass: SessionGuard },
        LiveGateway,
        { provide: WEB_URL, useValue: config.WEB_URL },
        { provide: BASE_PATH, useValue: config.BASE_PATH },
        { provide: INTERNAL_TOKEN, useValue: config.INTERNAL_TOKEN },
        {
          provide: OUTBOX_REPOSITORY,
          inject: [DB],
          useFactory: (db: Db) => new OutboxPrismaRepository(db.client),
        },
        {
          provide: CONNECTED_APPS_REPOSITORY,
          inject: [DB],
          useFactory: (db: Db) => new ConnectedAppsPrismaRepository(db),
        },
        // Started by main.ts after listen. It closes before the database does.
        { provide: Jobs, useFactory: () => new Jobs() },
        {
          provide: EventsClient,
          useFactory: () =>
            new EventsClient(config.EVENTS_URL, config.INTERNAL_TOKEN),
        },
      ],
    };
  }

  async onApplicationShutdown() {
    await this.db.close();
  }
}

export async function createApp(
  config: Config,
  {
    adapter = new FastifyAdapter({ trustProxy: config.TRUST_PROXY }),
    imports = [] as DynamicModule['imports'],
    // Spec generation passes a stub: Better Auth opens the database when it starts.
    authFactory = createAuth,
  } = {},
): Promise<NestFastifyApplication> {
  logRequests(adapter.getInstance());
  // rawBody: Better Auth needs the exact bytes. Never set bodyParser: false,
  // it turns rawBody off with no error.
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule.forRoot(config, imports, authFactory),
    adapter,
    // abortOnError: false makes a failed start reject instead of aborting the process.
    { rawBody: true, abortOnError: false },
  );
  app.setGlobalPrefix(`${config.BASE_PATH}/api`, {
    exclude: ['health', 'internal/{*path}', '.well-known/{*path}'],
  });
  app.useWebSocketAdapter(
    new LiveAdapter(app, `${config.BASE_PATH}/socket.io`),
  );
  // The web app is another origin and sends the session cookie. No other origin may.
  app.enableCors({
    origin: config.WEB_URL,
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'],
  });
  return app;
}
