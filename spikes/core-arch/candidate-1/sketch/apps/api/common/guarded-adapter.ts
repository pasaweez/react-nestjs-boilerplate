// apps/api/src/common/sqlite/guarded-adapter.ts  -- port of spikes/core-p2/app/lib.ts (observed there)
import type { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';

/**
 * Wraps the adapter factory so that:
 *  1. every query and transaction goes through one FIFO lock (drop when the adapter is >= 7.11; inferred)
 *  2. each transaction's first statement takes SQLite's write lock: DELETE FROM _prisma_migrations WHERE 0
 *     (needs a database built by `migrate deploy`, not `db push`)
 *  3. a failed COMMIT is followed by ROLLBACK (prisma/orm#29933)
 * Invariant: no acknowledged write can join another caller's transaction.
 */
export function guardedAdapter(factory: PrismaBetterSqlite3, opts: { lockTimeoutMs: number }): PrismaBetterSqlite3 {
  // TODO
  // connect = factory.connect; factory.connect = async () => patch(await connect())
  // patch: queryRaw/executeRaw/executeScript -> lock(); try call; finally release
  //        startTransaction -> lock(); tx = start(); run lock-first stmt (on error rollback+release);
  //                            wrap executeRaw for COMMIT guard; wrap commit/rollback to release
  throw new Error('not implemented');
}
