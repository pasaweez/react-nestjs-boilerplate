// TypeORM repositories for Postgres and SQLite.
import { QueryFailedError, type DataSource, type EntityManager } from "typeorm";
import { DuplicateEmailError, type DataLayer, type Repos } from "../shared/domain.js";
import { newId } from "../shared/env.js";
import type { AlertRow, AreaRow, QuakeRow, UserRow } from "./entities.sql.js";

const isUnique = (e: unknown) => {
  if (!(e instanceof QueryFailedError)) return false;
  const code = (e.driverError as { code?: string })?.code;
  return code === "23505" || String(code).startsWith("SQLITE_CONSTRAINT");
};

function repos(m: EntityManager): Repos {
  const U = m.getRepository<UserRow>("User"), A = m.getRepository<AreaRow>("WatchArea"), Q = m.getRepository<QuakeRow>("Quake"), L = m.getRepository<AlertRow>("Alert");
  return {
    users: {
      async create(email, id) {
        const row = { id: id ?? newId(), email, createdAt: new Date() };
        try { await U.insert(row); } catch (e) { if (isUnique(e)) throw new DuplicateEmailError(email, { cause: e }); throw e; }
        return row;
      },
      async getById(id) { return U.findOneBy({ id }); },
    },
    areas: {
      async create(a) { const id = a.id ?? newId(); await A.insert({ ...a, id }); return { ...a, id }; },
      async listByUser(userId, limit = 100) { return A.find({ where: { userId }, take: limit }); },
    },
    alerts: {
      async create(a) { const id = a.id ?? newId(); await L.insert({ ...a, id }); return { ...a, id }; },
      async listByArea(areaId) { return L.find({ where: { areaId } }); },
    },
    quakes: {
      async insert(q) { await Q.insert(q); },
      async upsert(q) { await Q.upsert(q, ["id"]); },
      async listRecent(since, minMag, limit) {
        return Q.createQueryBuilder("q").where("q.time >= :since AND q.mag >= :minMag", { since, minMag }).orderBy("q.time", "DESC").take(limit).getMany();
      },
    },
  };
}

export const makeSqlLayer = (ds: DataSource): DataLayer => ({
  ...repos(ds.manager),
  transaction: (fn) => ds.transaction((m) => fn(repos(m))),
  close: () => ds.destroy(),
});
