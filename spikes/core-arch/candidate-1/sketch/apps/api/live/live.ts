// apps/api/src/live/{live.module,live.publisher,live.gateway}.ts
import type { DynamicModule } from '@nestjs/common';
import type { z } from 'zod';
import type { LiveEventDef } from '@repo/schemas';

export class LiveContribution {
  constructor(readonly defs: readonly LiveEventDef[]) {}
}

/** Same mechanism as OutboxModule: forRoot() once, forFeature() per feature. Drives asyncapi generation. */
export declare class LiveModule {
  static forRoot(): DynamicModule;
  static forFeature(defs: readonly LiveEventDef[]): DynamicModule;
}

export declare class LivePublisher {
  /** Call AFTER commit. jobId makes a retried publish a no-op while the job exists. Room is user:<userId>. */
  publish<D extends LiveEventDef>(def: D, userId: string, data: z.input<D['data']>, jobId: string): Promise<void>;
}
// live.gateway.ts: io.use() session check (copy auth.token into headers for bearer), join user:<id>;
// 'live-push' processor: io.to(`user:${userId}`).emit(name, data). Sharded Redis adapter.
