// Same dataset recipe as spikes/data-layer/ts/src/bench/data.ts (mulberry32 seeds 42 and 7) and the same op picks as ops.ts.
import { randomBytes } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, "..");
export const DATA = path.join(ROOT, "data");
export const newId = () => randomBytes(12).toString("hex");

export function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hex24 = (r) => Array.from({ length: 24 }, () => Math.floor(r() * 16).toString(16)).join("");
export const N_USERS = 1000, N_HEAVY = 250, AREAS_PER = 20, N_QUAKES = 50000;

export function dataset(t0) {
  const r = mulberry32(42);
  const userIds = Array.from({ length: N_USERS }, () => hex24(r));
  const quakeIds = Array.from({ length: N_QUAKES }, () => "us" + hex24(r).slice(0, 10));
  return { userIds, heavyIds: userIds.slice(0, N_HEAVY), quakeIds, t0 };
}

export const OPS = ["getById", "listAreas20", "insertQuake", "upsertQuake", "listRecent200", "txUserArea"];

/** Same call arguments for every variant: the i-th call of an op uses the i-th pseudo-random pick. */
export function makeOps(ds, seedN = 1) {
  const r = mulberry32(seedN);
  const pick = (a) => a[Math.floor(r() * a.length)];
  let k = 0;
  return {
    next() {
      const uid = pick(ds.userIds), hid = pick(ds.heavyIds), qid = pick(ds.quakeIds), n = k++;
      const uniq = `${seedN}-${n}-${newId().slice(0, 8)}`;
      const now = Date.now();
      return {
        getById: (v) => v.getById(uid),
        listAreas20: (v) => v.listAreas(hid, 20),
        insertQuake: (v) => v.insertQuake({ id: `in${uniq}`, mag: 3, place: "ins", time: new Date(now), lat: 1, lon: 2 }),
        upsertQuake: (v) => v.upsertQuake({ id: qid, mag: 1 + (n % 7), place: "ups", time: new Date(ds.t0 - (n % 1000) * 1000), lat: 1, lon: 2 }),
        listRecent200: (v) => v.listRecent(new Date(now - 24 * 3600_000), 2.5, 200),
        txUserArea: (v) => v.txUserArea(`tx-${uniq}@bench.io`, newId(), newId()),
      };
    },
  };
}
