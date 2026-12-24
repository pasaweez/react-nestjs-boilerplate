// apps/api/src/outbox/outbox.service.ts, outbox.repository.ts, outbox.prisma-repository.ts
import type { z } from 'zod';
import type { EventDef } from '@repo/schemas';
import { Inject, Injectable } from '@nestjs/common';
import type { Tx } from '../common/tx';
import { EventCatalog } from './catalog';

export interface RaiseInput<D extends EventDef> {
  ownerId: string; // replaced by SYSTEM_OWNER when def.audience === 'system'
  eventKey: string; // stable per business fact, e.g. task.completed:<id>:<completedAt>
  data: z.input<D['data']>;
}

@Injectable()
export class OutboxService {
  constructor(
    @Inject(EventCatalog) private readonly catalog: EventCatalog,
    @Inject(OUTBOX_REPOSITORY) private readonly repo: OutboxRepository,
  ) {}

  /**
   * The one way app code writes an event. Requires a Tx, so it cannot be called non-atomically.
   * Throws if def was not registered with OutboxModule.forFeature (rolls the business write back).
   * Parses data with def.data. Repeating an eventKey is a no-op.
   */
  raise<D extends EventDef<string, z.ZodObject, 'app'>>(tx: Tx, def: D, input: RaiseInput<D>): Promise<void> {
    throw new Error('not implemented');
  }
}

export interface OutboxRow {
  id: string;
  eventId: string;
  eventType: string;
  eventKey: string;
  ownerId: string;
  payload: string; // JSON of data only
  createdAt: Date;
}

export const OUTBOX_REPOSITORY = Symbol('OutboxRepository');
export interface OutboxRepository {
  /** upsert on eventKey with empty update */
  insert(tx: Tx, row: Omit<OutboxRow, 'id' | 'eventId' | 'createdAt'>): Promise<void>;
  /**
   * UPDATE OutboxEvent SET lockedUntil=?, attempts=attempts+1
   *  WHERE id=(SELECT id FROM OutboxEvent WHERE status='pending' AND lockedUntil<? ORDER BY createdAt LIMIT 1)
   *  RETURNING *            -- $queryRaw, both times bound from JS (never SQL datetime())
   */
  claim(now: Date, leaseMs: number): Promise<OutboxRow | null>;
  markHandedOff(id: string, now: Date): Promise<void>;
  deleteHandedOffBefore(cutoff: Date): Promise<number>;
}
