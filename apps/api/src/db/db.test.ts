import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import Database from 'better-sqlite3';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { PrismaClient } from '../generated/client.ts';
import { createDb, guardAdapter, type Db } from './db.ts';

const root = join(import.meta.dirname, '../..');
const WRITES = 500;
let dir: string;
let template: string;
let count = 0;
const cleanups: (() => unknown)[] = [];

beforeAll(() => {
  const cache = join(root, 'node_modules/.cache');
  mkdirSync(cache, { recursive: true });
  dir = mkdtempSync(join(cache, 'db-test-'));
  template = join(dir, 'template.db');
  execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
    cwd: root,
    env: { ...process.env, DATABASE_URL: `file:${template}` },
    stdio: 'pipe',
  });
  const raw = new Database(template);
  raw.pragma('journal_mode = WAL');
  raw.close();
}, 60_000);
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function freshFile() {
  const file = join(dir, `${++count}.db`);
  copyFileSync(template, file);
  return file;
}

function open(options?: { unsafeNoLock?: boolean }, file = freshFile()) {
  const db = createDb(`file:${file}`, options);
  cleanups.push(() => db.close());
  return { db, file };
}

/** A second connection sees committed rows only. */
function second(file: string) {
  const connection = new Database(file, { timeout: 0 });
  cleanups.push(() => connection.close());
  return connection;
}

const committedKeys = (file: string) =>
  second(file)
    .prepare('SELECT eventKey FROM OutboxEvent ORDER BY eventKey')
    .pluck()
    .all();

const row = (eventKey: string) => ({
  eventType: 't',
  eventKey,
  ownerId: 'o',
  payload: '{}',
});

/** Plain writes that start outside the transaction, but run while it is open. */
function writesDuring(client: Pick<Db['client'], 'outboxEvent'>) {
  const gate = Promise.withResolvers<void>();
  let ok = 0;
  const done = Promise.all(
    Array.from({ length: WRITES }, async (_, i) => {
      await gate.promise;
      await client.outboxEvent.create({ data: row(`out${i}`) });
      ok++;
    }),
  );
  return { release: gate.resolve, result: () => done.then(() => ok) };
}

async function writesDuringRollback(db: Db) {
  const writes = writesDuring(db.client);
  await expect(
    db.transaction(async (tx) => {
      await tx.outboxEvent.create({ data: row('in') });
      writes.release();
      await sleep(200);
      throw new Error('rollback');
    }),
  ).rejects.toThrow('rollback');
  const ok = await writes.result();
  return { ok, kept: await db.client.outboxEvent.count() };
}

/** Batch form, only reachable on a raw client. It fails on the duplicate key at the end. */
async function writesDuringFailedBatch(options?: { unsafeNoLock?: boolean }) {
  const factory = guardAdapter(
    new PrismaBetterSqlite3({ url: `file:${freshFile()}` }),
    options,
  );
  const connect = factory.connect.bind(factory);
  factory.connect = async () => {
    const adapter = await connect();
    const start = adapter.startTransaction.bind(adapter);
    adapter.startTransaction = async (level) => {
      const tx = await start(level);
      writes.release();
      return tx;
    };
    return adapter;
  };
  const prisma = new PrismaClient({ adapter: factory });
  cleanups.push(() => prisma.$disconnect());
  const writes = writesDuring(prisma);
  const keys = [...Array(50).keys(), 0];
  await expect(
    prisma.$transaction(
      keys.map((i) => prisma.outboxEvent.create({ data: row(`in${i}`) })),
    ),
  ).rejects.toThrow('Unique constraint');
  const ok = await writes.result();
  return { ok, kept: await prisma.outboxEvent.count() };
}

describe('SQLite guard', () => {
  it('keeps every plain write made during a rolled-back transaction', async () => {
    const { db } = open();
    expect(await writesDuringRollback(db)).toEqual({
      ok: WRITES,
      kept: WRITES,
    });
  });

  it('keeps every plain write made during a failed batch transaction', async () => {
    expect(await writesDuringFailedBatch()).toEqual({
      ok: WRITES,
      kept: WRITES,
    });
  });

  it('control: without the lock, writes reported OK are lost', async () => {
    const { db } = open({ unsafeNoLock: true });
    const interactive = await writesDuringRollback(db);
    const batch = await writesDuringFailedBatch({ unsafeNoLock: true });
    for (const { ok, kept } of [interactive, batch]) {
      expect(ok).toBe(WRITES);
      expect(kept).toBeLessThan(ok);
    }
  });

  it('commits on success and leaves 0 rows on rollback', async () => {
    const { db, file } = open();
    await expect(
      db.transaction(async (tx) => {
        await tx.outboxEvent.create({ data: row('a') });
        await tx.outboxEvent.create({ data: row('b') });
        throw new Error('rollback');
      }),
    ).rejects.toThrow('rollback');
    expect(committedKeys(file)).toEqual([]);
    await db.transaction((tx) => tx.outboxEvent.create({ data: row('c') }));
    expect(committedKeys(file)).toEqual(['c']);
  });

  it('rejects the outer client and a nested transaction inside a transaction', async () => {
    const { db } = open();
    let later: Promise<number> | undefined;
    const ended = Promise.withResolvers<void>();
    await db.transaction(async (tx) => {
      const { client } = db;
      await expect(client.outboxEvent.count()).rejects.toThrow(
        'OUTER_CLIENT_IN_TX',
      );
      await expect(
        client.outboxEvent.findUnique({ where: { id: 'x' } }),
      ).rejects.toThrow('OUTER_CLIENT_IN_TX');
      await expect(
        client.outboxEvent.create({ data: row('x') }),
      ).rejects.toThrow('OUTER_CLIENT_IN_TX');
      await expect(client.$queryRaw`SELECT 1`).rejects.toThrow(
        'OUTER_CLIENT_IN_TX',
      );
      await expect(db.transaction(() => Promise.resolve())).rejects.toThrow(
        'OUTER_CLIENT_IN_TX',
      );
      await tx.outboxEvent.create({ data: row('tx') });
      // Work started here that runs after the commit is not "inside" any more.
      later = ended.promise.then(() => db.client.outboxEvent.count());
    });
    ended.resolve();
    expect(await later).toBe(1);
  });

  it('has no way to $transaction on the client', () => {
    const { db } = open();
    const client = db.client as unknown as Record<string, unknown>;
    for (const prop of ['$transaction', '$extends', '$parent'])
      expect(client[prop]).toBeUndefined();
  });

  it('takes the write lock before the first statement of a transaction', async () => {
    const { db, file } = open();
    const other = second(file);
    await db.transaction(() => {
      expect(() => other.exec('BEGIN IMMEDIATE')).toThrow('database is locked');
      return Promise.resolve();
    });
  });

  it('releases the lock when the write lock cannot be taken', async () => {
    // No migrations table, so the first statement of each transaction fails.
    const { db } = open(undefined, join(dir, `empty-${++count}.db`));
    for (let i = 0; i < 2; i++) {
      await expect(db.transaction(() => Promise.resolve())).rejects.toThrow(
        '_prisma_migrations',
      );
    }
    await expect(db.client.$queryRaw`SELECT 1 AS one`).resolves.toHaveLength(1);
  });

  it('rolls back when COMMIT fails, so later writes are really committed', async () => {
    const file = freshFile();
    // Fail one COMMIT below the guard, the way a busy database does.
    // oxlint-disable-next-line typescript/unbound-method -- called with `this` below
    const connect = PrismaBetterSqlite3.prototype.connect;
    cleanups.push(() => {
      PrismaBetterSqlite3.prototype.connect = connect;
    });
    let armed = true;
    PrismaBetterSqlite3.prototype.connect = async function (
      this: PrismaBetterSqlite3,
    ) {
      const adapter = await connect.call(this);
      const { client } = adapter as unknown as { client: Database.Database };
      const prepare = client.prepare.bind(client);
      client.prepare = (text: string) => {
        if (armed && text === 'COMMIT') {
          armed = false;
          throw Object.assign(new Error('database is locked'), {
            code: 'SQLITE_BUSY',
          });
        }
        return prepare(text);
      };
      return adapter;
    };
    const { db } = open(undefined, file);

    await expect(
      db.transaction((tx) => tx.outboxEvent.create({ data: row('failed') })),
    ).rejects.toThrow();
    expect(armed).toBe(false);
    await db.client.outboxEvent.create({ data: row('plain-after') });
    await db.transaction((tx) =>
      tx.outboxEvent.create({ data: row('tx-after') }),
    );
    expect(committedKeys(file)).toEqual(['plain-after', 'tx-after']);
  });
});
