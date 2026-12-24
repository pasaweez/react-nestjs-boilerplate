// Deterministic dataset (ids and emails are the same for every candidate and the Go bench uses the same recipe).
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { DATA_DIR } from "../shared/env.js";
import type { DataLayer } from "../shared/domain.js";

export function mulberry32(a: number) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hex24 = (r: () => number) => Array.from({ length: 24 }, () => Math.floor(r() * 16).toString(16)).join("");

export const N_USERS = 1000, N_HEAVY = 250, AREAS_PER = 20, N_QUAKES = 50000;
export interface Dataset { userIds: string[]; heavyIds: string[]; quakeIds: string[]; t0: number }

export function dataset(t0: number): Dataset {
  const r = mulberry32(42);
  const userIds = Array.from({ length: N_USERS }, () => hex24(r));
  const quakeIds = Array.from({ length: N_QUAKES }, () => "us" + hex24(r).slice(0, 10));
  return { userIds, heavyIds: userIds.slice(0, N_HEAVY), quakeIds, t0 };
}

const META = path.join(DATA_DIR, "seed-meta.json");
export function loadMeta(): { t0: number } { return existsSync(META) ? JSON.parse(readFileSync(META, "utf8")) : { t0: 0 }; }
export const saveMeta = (m: { t0: number }) => writeFileSync(META, JSON.stringify(m));

async function pool<T>(items: T[], n: number, fn: (x: T, i: number) => Promise<void>) {
  let next = 0;
  await Promise.all(Array.from({ length: n }, async () => { for (;;) { const i = next++; if (i >= items.length) return; await fn(items[i]!, i); } }));
}

/** Seed through the repository API only, so every candidate writes its own representation. */
export async function seed(dl: DataLayer, ds: Dataset, conc = 8) {
  const r = mulberry32(7);
  await pool(ds.userIds, conc, (id, i) => dl.users.create(`user${i}@bench.io`, id).then(() => {}));
  const areas = ds.heavyIds.flatMap((uid) => Array.from({ length: AREAS_PER }, (_, k) => ({ userId: uid, name: `area-${k}`, lat: r() * 180 - 90, lon: r() * 360 - 180, radiusKm: 50 + k, minMagnitude: 2.5 })));
  await pool(areas, conc, (a) => dl.areas.create(a).then(() => {}));
  const span = 10 * 24 * 3600 * 1000;
  const qs = ds.quakeIds.map((id) => ({ id, mag: Math.round(r() * 80) / 10, place: "bench place", time: new Date(ds.t0 - Math.floor(r() * span)), lat: r() * 180 - 90, lon: r() * 360 - 180 }));
  await pool(qs, conc, (q) => dl.quakes.insert(q));
}
