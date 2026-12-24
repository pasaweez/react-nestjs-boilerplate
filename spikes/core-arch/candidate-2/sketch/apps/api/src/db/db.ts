/**
 * The SQLite safety layer (P2). The ONLY place that builds a PrismaClient in api.
 * Lint: the generated client may be imported only by `src/db/*.ts` and `*.prisma-repository.ts`.
 *
 * Four guards, all from P2 "Data favors":
 *  1. FIFO lock around every adapter query and transaction        (#30623; drop on adapter 7.11)
 *  2. write lock as the first statement of each transaction        (read-then-write failed ~20% across 2 processes)
 *  3. ROLLBACK when COMMIT throws                                  (#29933; acknowledged writes vanish otherwise)
 *  4. "outer client used inside a transaction" error, as a client extension with AsyncLocalStorage
 *     (adapter-level check is wrong for batched findUnique, P2 q3-checks)
 *
 * Public surface: `Db` = { client, transaction }. `client` has no `$transaction`, so `transaction()`
 * is the one way in and guard 4 always applies. Better Auth gets `db.client` too (same lock).
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from '../generated/prisma/client.js';

type Base = PrismaClient;
/** Transaction client handed to repositories. Opaque brand so `appendEvents` cannot get the outer client. */
export type Tx = Omit<Parameters<Parameters<Base['$transaction']>[0]>[0], never> & { readonly __tx: true };
/** The outer client. `$transaction` removed on purpose. */
export type DbClient = Omit<Base, '$transaction'>;

export interface Db {
  readonly client: DbClient;
  /** Interactive transaction with guards 1-4. Keep it short: better-sqlite3 blocks the event loop (P2 wedge). */
  transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T>;
  /** Close the SQLite handle. Called from the Nest shutdown hook. */
  close(): Promise<void>;
}

export interface DbOptions {
  /** `file:...`; `:memory:` for spec generation (no file touched). */
  url: string;
  /** Interactive tx: maxWait / timeout ms. Lock wait must be longer than tx timeout (P2: else LOCK_TIMEOUT wins). */
  txMaxWaitMs: number;
  txTimeoutMs: number;
  /** Set by config from the installed adapter version; false on >= 7.11 (#30701 released). */
  useAdapterLock: boolean;
}

const inTx = new AsyncLocalStorage<true>();

/** Lazy: no SQLite handle is opened until the first query (spec generation builds the app with no file). */
export function createDb(opts: DbOptions): Db {
  const adapter = guardAdapter(new PrismaBetterSqlite3({ url: opts.url }), opts);
  const base = new PrismaClient({ adapter, transactionOptions: { maxWait: opts.txMaxWaitMs, timeout: opts.txTimeoutMs } });
  const client = base.$extends({
    query: {
      // TODO guard 4: for every model op and raw op on the OUTER client,
      // if (inTx.getStore()) throw new Error('OUTER_CLIENT_IN_TX: use the tx argument');
      $allOperations: ({ args, query }) => {
        if (inTx.getStore()) throw new Error('OUTER_CLIENT_IN_TX: outer Prisma client used inside a transaction; use the tx argument');
        return query(args);
      },
    },
  });
  return {
    client: hideTransaction(client),
    // Transactions start on the unextended `base` (P2: the extension check is right only then).
    transaction: (fn) => base.$transaction((tx) => inTx.run(true, () => fn(tx as unknown as Tx))),
    close: () => base.$disconnect(),
  };
}

/**
 * Wraps the adapter factory (guards 1, 2, 3). Pseudocode of the P2 `lib.ts` that lost 0 writes:
 *
 *   const lock = fifoMutex()
 *   queryRaw / executeRaw (outside a tx):  if useAdapterLock: await lock.run(() => inner.queryRaw(q))
 *   startTransaction():
 *     release = useAdapterLock ? await lock.acquire() : noop      // held until commit/rollback
 *     tx = await inner.startTransaction()                          // on throw: release(); rethrow   (#30881)
 *     await tx.executeRaw('DELETE FROM _prisma_migrations WHERE 0') // guard 2: write lock first; not BEGIN IMMEDIATE (#30881 wedge)
 *     tx.commit = async () => { try { await innerCommit() } catch (e) { await tx.executeRaw('ROLLBACK').catch(noop); throw e } finally { release() } } // guard 3
 *     tx.rollback = async () => { try { await innerRollback() } finally { release() } }
 *
 * Implicit transactions (nested writes, batch) also go through startTransaction, so they get 1-3 too.
 */
function guardAdapter<A>(factory: A, _opts: DbOptions): A {
  throw new Error('not implemented');
}

/** Runtime half of the `Omit<..., '$transaction'>` type: a Proxy whose `$transaction` throws. */
function hideTransaction<C>(_client: C): DbClient {
  throw new Error('not implemented');
}
