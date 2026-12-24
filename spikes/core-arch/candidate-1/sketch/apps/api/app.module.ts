// apps/api/src/app.module.ts  and  src/examples.ts
import { Module, type DynamicModule, type Type } from '@nestjs/common';

// src/examples.ts  -- the ONLY core file that may import from ./examples/**
export const examples: Array<Type<unknown> | DynamicModule> = [];
// with E1 and E5 it reads:
//   import { TasksModule } from './examples/tasks/tasks.module';
//   export const examples = [TasksModule];

@Module({
  imports: [
    // infrastructure (global): ConfigModule, SqliteModule(PrismaService), RedisModule, BullModule.forRoot,
    //   DiscoveryModule, ThrottlerModule(redis storage), OutboxModule.forRoot(), LiveModule.forRoot()
    // core features: AuthModule, UsersModule, InternalModule (api-key verify), WebhooksModule
    //   (gateway to events + inbound verify/dedup; imports OutboxModule.forFeature([webhookTest, userCreated])),
    //   HealthModule
    ...examples,
  ],
  // APP_GUARD SessionGuard; APP_PIPE StandardSchemaValidationPipe; APP_FILTER DomainExceptionFilter
})
export class AppModule {}

// apps/api/src/config.ts -- the only reader of process.env
import type { z } from 'zod';
/** Examples declare their own variables through this, so their config leaves with their folder. */
export function readEnv<S extends z.ZodObject>(schema: S): z.infer<S> {
  throw new Error('not implemented');
}
