import { newId } from "../shared/env.js";
import { mulberry32, type Dataset } from "./data.js";
import type { DataLayer } from "../shared/domain.js";

export const OPS = ["getById", "listAreas20", "insertQuake", "upsertQuake", "listRecent200", "txUserArea"] as const;
export type Op = (typeof OPS)[number];

/** Same call sequence for every candidate: the i-th call of an op uses the i-th pseudo-random pick. */
export function makeOps(ds: Dataset, seedN = 1) {
  const r = mulberry32(seedN);
  const picks = { user: () => ds.userIds[Math.floor(r() * ds.userIds.length)]!, heavy: () => ds.heavyIds[Math.floor(r() * ds.heavyIds.length)]!, quake: () => ds.quakeIds[Math.floor(r() * ds.quakeIds.length)]! };
  let k = 0;
  return {
    next(): Record<Op, (dl: DataLayer) => Promise<unknown>> {
      const uid = picks.user(), hid = picks.heavy(), qid = picks.quake(), n = k++;
      const uniq = `${seedN}-${n}-${newId().slice(0, 8)}`;
      return {
        getById: (dl) => dl.users.getById(uid),
        listAreas20: (dl) => dl.areas.listByUser(hid, 20),
        insertQuake: (dl) => dl.quakes.insert({ id: `in${uniq}`, mag: 3, place: "ins", time: new Date(), lat: 1, lon: 2 }),
        upsertQuake: (dl) => dl.quakes.upsert({ id: qid, mag: 1 + (n % 7), place: "ups", time: new Date(ds.t0 - (n % 1000) * 1000), lat: 1, lon: 2 }),
        listRecent200: (dl) => dl.quakes.listRecent(new Date(Date.now() - 24 * 3600_000), 2.5, 200),
        txUserArea: (dl) => dl.transaction(async (t) => { const u = await t.users.create(`tx-${uniq}@bench.io`); await t.areas.create({ userId: u.id, name: "tx", lat: 1, lon: 1, radiusKm: 5, minMagnitude: 3 }); }),
      };
    },
  };
}
