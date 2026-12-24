// Prisma repositories shared by the 3 generated clients (postgres/sqlite on Prisma 7, mongodb on Prisma 6.19).
// The three generated clients have the same model API but are three different TypeScript types, so common code is typed against one and the others are cast.
import type { PrismaClient } from "./generated/postgres/client.js";
import type { Prisma } from "./generated/postgres/client.js";
import { DuplicateEmailError, type DataLayer, type Repos } from "../shared/domain.js";
import { newId } from "../shared/env.js";

type Db = PrismaClient | Prisma.TransactionClient;
const isUnique = (e: unknown) => (e as { code?: string })?.code === "P2002";

export function repos(db: Db): Repos {
  return {
    users: {
      async create(email, id) {
        const data = { id: id ?? newId(), email, createdAt: new Date() };
        try { await db.user.create({ data }); } catch (e) { if (isUnique(e)) throw new DuplicateEmailError(email, { cause: e }); throw e; }
        return data;
      },
      async getById(id) { return db.user.findUnique({ where: { id } }); },
    },
    areas: {
      async create(a) { const id = a.id ?? newId(); await db.watchArea.create({ data: { ...a, id } }); return { ...a, id }; },
      async listByUser(userId, limit = 100) { return db.watchArea.findMany({ where: { userId }, take: limit }); },
    },
    alerts: {
      async create(a) { const id = a.id ?? newId(); await db.alert.create({ data: { ...a, id } }); return { ...a, id }; },
      async listByArea(areaId) { return db.alert.findMany({ where: { areaId } }); },
    },
    quakes: {
      async insert(q) { await db.quake.create({ data: q }); },
      async upsert(q) { const { id, ...rest } = q; await db.quake.upsert({ where: { id }, create: q, update: rest }); },
      async listRecent(since, minMag, limit) { return db.quake.findMany({ where: { time: { gte: since }, mag: { gte: minMag } }, orderBy: { time: "desc" }, take: limit }); },
    },
  };
}

export const makeLayer = (client: unknown): DataLayer => {
  const c = client as PrismaClient;
  return {
    ...repos(c),
    transaction: (fn) => c.$transaction((tx) => fn(repos(tx))),
    close: () => c.$disconnect(),
  };
};
