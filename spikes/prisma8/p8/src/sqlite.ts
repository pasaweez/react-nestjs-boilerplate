// Prisma 8 rc, SQLite service. Repos use db.orm.<Model> (unbound namespace).
import sqlite from "@prisma/orm-sqlite/runtime";
import { contractFromJson } from "@prisma/orm-sqlite/static";
import type { Contract } from "./contracts/sqlite/contract.js";
import contractJson from "./contracts/sqlite/contract.json" with { type: "json" };
import { DuplicateEmailError, type DataLayer, type Repos } from "../../ts/dist/shared/domain.js";
import { newId } from "../../ts/dist/shared/env.js";

export const contract = contractFromJson<Contract>(contractJson);
export const openSqlite = (path: string) => sqlite({ contract, path });
type Client = ReturnType<typeof openSqlite>;
type Tx = Parameters<Parameters<Client["transaction"]>[0]>[0];
type Db = Client | Tx;

export const UNIQUE_LOG: unknown[] = [];
function isUnique(e: unknown) {
  UNIQUE_LOG.push(e);
  return (e as { sqlState?: string })?.sqlState === "23505"; // SqlQueryError, SQLSTATE unique violation
}

export function repos(db: Db): Repos {
  return {
    users: {
      async create(email, id) {
        const data = { id: id ?? newId(), email, createdAt: new Date() };
        try { await db.orm.User.create(data); } catch (e) { if (isUnique(e)) throw new DuplicateEmailError(email, { cause: e }); throw e; }
        return data;
      },
      async getById(id) { const r = await db.orm.User.first({ id }); return r ? { id: r.id, email: r.email, createdAt: r.createdAt } : null; },
    },
    areas: {
      async create(a) { const id = a.id ?? newId(); await db.orm.WatchArea.create({ ...a, id }); return { ...a, id }; },
      async listByUser(userId, limit = 100) { return await db.orm.WatchArea.where({ userId }).limit(limit).all(); },
    },
    alerts: {
      async create(a) { const id = a.id ?? newId(); await db.orm.Alert.create({ ...a, id }); return { ...a, id }; },
      async listByArea(areaId) { return await db.orm.Alert.where({ areaId }).all(); },
    },
    quakes: {
      async insert(q) { await db.orm.Quake.create(q); },
      async upsert(q) { const { id, ...rest } = q; await db.orm.Quake.where({ id }).upsert({ create: q, update: rest }); },
      async listRecent(since, minMag, limit) {
        return await db.orm.Quake.where((x) => x.time.gte(since)).where((x) => x.mag.gte(minMag)).orderBy((x) => x.time.desc()).limit(limit).all();
      },
    },
  };
}

export const makeSqliteLayer = (c: Client): DataLayer => ({
  ...repos(c),
  transaction: (fn) => c.transaction((tx) => fn(repos(tx))),
  close: async () => { await c.close(); },
});

/** Same pragmas the data-layer harness gives Prisma 7 and MikroORM: WAL + synchronous NORMAL (Prisma 8 default is journal_mode=delete, synchronous=FULL). */
export async function applyPragmas(c: Client) {
  await c.query(c.raw.sql`PRAGMA journal_mode = WAL`.returnsRow({ journal_mode: { codecId: "sqlite/text@1", nullable: true } }).build());
  await c.execute(c.raw.sql`PRAGMA synchronous = NORMAL`.affectedCount().build() as never);
}
