// apps/api/src/outbox/event-catalog.ts + outbox.module.ts
import { type DynamicModule, Inject, Injectable, Module } from '@nestjs/common';
import { DiscoveryService } from '@nestjs/core';
import type { EventDef } from '@repo/schemas';

/** A value provider registered by forFeature(); found by instanceof. */
export class EventContribution {
  constructor(readonly defs: readonly EventDef[]) {}
}

@Injectable()
export class EventCatalog {
  constructor(@Inject(DiscoveryService) private readonly discovery: DiscoveryService) {}

  /**
   * Lazy and memoised, NOT filled in onModuleInit: spec generation calls this on an app
   * that was created but never init()ed. Throws on two different definitions with one type.
   */
  all(): readonly EventDef[] {
    // TODO: discovery.getProviders().map(w => w.instance).filter(i => i instanceof EventContribution).flatMap(i => i.defs)
    throw new Error('not implemented');
  }
  /** true only for the identical object that was registered */
  has(def: EventDef): boolean {
    throw new Error('not implemented');
  }
}

@Module({})
export class OutboxModule {
  /** AppModule, once: global EventCatalog, OutboxService, repository, relay processor, scheduler. */
  static forRoot(): DynamicModule {
    throw new Error('not implemented');
  }
  /** A feature lists the events it can raise. This is the only registration step. */
  static forFeature(defs: readonly EventDef[]): DynamicModule {
    return {
      module: OutboxModule,
      providers: [{ provide: Symbol('event-contribution'), useValue: new EventContribution(defs) }],
    };
  }
}
