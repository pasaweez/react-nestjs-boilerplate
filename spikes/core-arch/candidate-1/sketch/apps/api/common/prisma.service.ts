// apps/api/src/common/sqlite/prisma.service.ts
// Importers allowed by lint: *.prisma-repository.ts and src/auth/auth.ts.
import type { OnModuleDestroy } from '@nestjs/common';
import type { Prisma, PrismaClient } from '../../generated/prisma/client';
import type { Tx } from '../tx';

/** $transaction is removed from the type: transaction() is the only way to open one. */
export type Db = Omit<PrismaClient, '$transaction' | '$connect' | '$disconnect' | '$extends'>;

export class PrismaService implements OnModuleDestroy {
  /**
   * Guarded client with a $allOperations extension that throws
   * OUTER_CLIENT_IN_TX when called inside transaction() (AsyncLocalStorage).
   * Better Auth gets this same object. Connects lazily (spec generation needs no database).
   */
  readonly db!: Db;

  /** Starts on the unextended client. A nested call throws (it would deadlock on the lock). Keep bodies short: busy waits block the event loop. */
  transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    throw new Error('not implemented');
  }
  onModuleDestroy(): Promise<void> {
    throw new Error('not implemented');
  }
}

/** Only *.prisma-repository.ts may call this (lint). */
export function asPrismaTx(tx: Tx): Prisma.TransactionClient {
  throw new Error('not implemented');
}
