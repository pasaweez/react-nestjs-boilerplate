// MikroORM repositories shared by all 3 drivers. `E` carries the per-driver entity classes.
import { UniqueConstraintViolationException, type EntityManager, type MikroORM } from "@mikro-orm/core";
import { DuplicateEmailError, type DataLayer, type Repos } from "../shared/domain.js";
import { newId } from "../shared/env.js";
import type { User, WatchArea, Quake, Alert } from "./entities.sql.js";

export interface E { User: typeof User; WatchArea: typeof WatchArea; Quake: typeof Quake; Alert: typeof Alert }

function repos(get: () => EntityManager, E: E, idOf: (hex: string) => unknown): Repos {
  const { User, WatchArea, Quake, Alert } = E;
  return {
    users: {
      async create(email, id) {
        const em = get();
        const u = em.create(User, { ...(idOf(id ?? newId()) as object), email, createdAt: new Date() } as never);
        try { await em.persist(u).flush(); } catch (e) {
          if (e instanceof UniqueConstraintViolationException) throw new DuplicateEmailError(email, { cause: e });
          throw e;
        }
        return { id: u.id, email: u.email, createdAt: u.createdAt };
      },
      async getById(id) {
        const u = await get().findOne(User, { id } as never);
        return u ? { id: u.id, email: u.email, createdAt: u.createdAt } : null;
      },
    },
    areas: {
      async create(a) {
        const em = get();
        const area = em.create(WatchArea, { ...(idOf(a.id ?? newId()) as object), user: em.getReference(User, a.userId as never), name: a.name, lat: a.lat, lon: a.lon, radiusKm: a.radiusKm, minMagnitude: a.minMagnitude } as never);
        await em.persist(area).flush();
        return { ...a, id: area.id };
      },
      async listByUser(userId, limit = 100) {
        const rows = await get().find(WatchArea, { user: userId } as never, { limit });
        return rows.map((r) => ({ id: r.id, userId: r.user.id, name: r.name, lat: r.lat, lon: r.lon, radiusKm: r.radiusKm, minMagnitude: r.minMagnitude }));
      },
    },
    alerts: {
      async create(a) {
        const em = get();
        const row = em.create(Alert, { ...(idOf(a.id ?? newId()) as object), area: em.getReference(WatchArea, a.areaId as never), quakeId: a.quakeId, sentAt: a.sentAt } as never);
        await em.persist(row).flush();
        return { ...a, id: row.id };
      },
      async listByArea(areaId) {
        const rows = await get().find(Alert, { area: areaId } as never);
        return rows.map((r) => ({ id: r.id, areaId: r.area.id, quakeId: r.quakeId, sentAt: r.sentAt }));
      },
    },
    quakes: {
      async insert(q) { const em = get(); await em.persist(em.create(Quake, q as never)).flush(); },
      async upsert(q) { await get().upsert(Quake, q as never); },
      async listRecent(since, minMag, limit) {
        const rows = await get().find(Quake, { time: { $gte: since }, mag: { $gte: minMag } } as never, { orderBy: { time: "desc" } as never, limit });
        return rows.map((r) => ({ id: r.id, mag: r.mag, place: r.place, time: r.time, lat: r.lat, lon: r.lon }));
      },
    },
  };
}

export function makeLayer(orm: MikroORM, E: E, idOf: (hex: string) => unknown): DataLayer {
  return {
    ...repos(() => orm.em.fork(), E, idOf),
    transaction: (fn) => orm.em.fork().transactional((tem) => fn(repos(() => tem, E, idOf))),
    close: () => orm.close(),
  };
}
