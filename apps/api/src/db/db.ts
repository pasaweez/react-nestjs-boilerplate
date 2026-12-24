import { AsyncLocalStorage } from 'node:async_hooks';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient, type Prisma } from '../generated/client.ts';

// Guard for prisma/orm#30623: on the better-sqlite3 adapter, a query joins another caller's open
// transaction and is lost when that transaction rolls back.
// ponytail: one global lock, so one query or transaction at a time per process. Drop the lock part
// (only that) when Prisma ships PR #30701, after the tests in db.test.ts pass on that version.
// A transaction that waits behind a long one fails with P2028 after Prisma's maxWait (2 s default).

/** The Nest injection token of the one `Db`. */
export const DB = Symbol('DB');
export type Tx = Prisma.TransactionClient & { readonly __tx: true };
/**
 * `$transaction` is undefined at runtime too: Better Auth then takes its non-transaction path.
 * `$extends` and `$parent` are hidden because both lead back to a `$transaction`.
 */
export type DbClient = Omit<PrismaClient, '$transaction' | '$extends'>;
const HIDDEN = new Set<PropertyKey>(['$transaction', '$extends', '$parent']);
export interface Db {
  client: DbClient;
  transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

type Adapter = Awaited<ReturnType<PrismaBetterSqlite3['connect']>>;
const sql = (text: string) => ({ sql: text, args: [], argTypes: [] });

export function guardAdapter(
  factory: PrismaBetterSqlite3,
  /** Test only: shows that the tests detect the bug. */
  { unsafeNoLock = false } = {},
): PrismaBetterSqlite3 {
  let tail: Promise<void> = Promise.resolve();
  async function lock(): Promise<() => void> {
    if (unsafeNoLock) return () => {};
    const prev = tail;
    let release!: () => void;
    tail = new Promise<void>((resolve) => (release = resolve));
    await prev;
    return release;
  }

  function locked<A, R>(run: (arg: A) => Promise<R>) {
    return async (arg: A) => {
      const release = await lock();
      try {
        return await run(arg);
      } finally {
        release();
      }
    };
  }

  async function begin(
    start: Adapter['startTransaction'],
    ...args: Parameters<typeof start>
  ) {
    const release = await lock();
    try {
      const tx = await start(...args);
      const exec = tx.executeRaw.bind(tx);
      const commit = tx.commit.bind(tx);
      const rollback = tx.rollback.bind(tx);
      try {
        // Takes SQLite's write lock now. A read-then-write transaction would otherwise fail when
        // another process writes. `BEGIN IMMEDIATE` is not used: prisma/orm#30881.
        await exec(sql('DELETE FROM _prisma_migrations WHERE 0'));
      } catch (error) {
        await exec(sql('ROLLBACK')).catch(() => {});
        await rollback();
        throw error;
      }
      // A failed COMMIT leaves SQLite inside the transaction: prisma/orm#29933.
      tx.executeRaw = async (query) => {
        try {
          return await exec(query);
        } catch (error) {
          if (query.sql === 'COMMIT')
            await exec(sql('ROLLBACK')).catch(() => {});
          throw error;
        }
      };
      tx.commit = () => commit().finally(release);
      tx.rollback = () => rollback().finally(release);
      return tx;
    } catch (error) {
      release();
      throw error;
    }
  }

  const connect = factory.connect.bind(factory);
  factory.connect = async () => {
    const adapter = await connect();
    const start = adapter.startTransaction.bind(adapter);
    adapter.queryRaw = locked(adapter.queryRaw.bind(adapter));
    adapter.executeRaw = locked(adapter.executeRaw.bind(adapter));
    adapter.executeScript = locked(adapter.executeScript.bind(adapter));
    adapter.startTransaction = (...args) => begin(start, ...args);
    return adapter;
  };
  return factory;
}

/** `url` is a `file:` URL of a migrated database. */
export function createDb(
  url: string,
  options: { unsafeNoLock?: boolean } = {},
): Db {
  const base = new PrismaClient({
    adapter: guardAdapter(new PrismaBetterSqlite3({ url }), options),
  });
  const inTx = new AsyncLocalStorage<{ open: boolean }>();
  // Inside a transaction the outer client would wait on the lock that the transaction holds.
  const assertOutsideTx = () => {
    if (inTx.getStore()?.open) {
      throw new Error(
        'OUTER_CLIENT_IN_TX: inside db.transaction, use the tx argument',
      );
    }
  };
  // Checked here, not in the adapter: Prisma batches `findUnique` calls of one tick.
  const extended = base.$extends({
    query: {
      $allOperations({ args, query }) {
        assertOutsideTx();
        return query(args);
      },
    },
  });
  const client = new Proxy(extended, {
    get: (target, prop): unknown =>
      HIDDEN.has(prop) ? undefined : Reflect.get(target, prop),
  }) as unknown as DbClient;

  return {
    client,
    async transaction(fn) {
      assertOutsideTx();
      return base.$transaction((tx) => {
        const scope = { open: true };
        return inTx.run(scope, async () => {
          try {
            return await fn(tx as Tx);
          } finally {
            scope.open = false;
          }
        });
      });
    },
    close: () => base.$disconnect(),
  };
}
