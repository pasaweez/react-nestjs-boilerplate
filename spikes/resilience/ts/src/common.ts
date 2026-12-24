// Shared by all TS variants: config, types, GeoJSON validation, cache adapters, hand-written breaker.
import { Redis } from 'ioredis';
import { createClient } from 'redis';

export type Quake = { id: string; mag: number; place: string; time: number; lon: number; lat: number; depth: number };
export type Entry = { fetchedAt: number; quakes: Quake[] };
export type Reply = { status: number; body: unknown; cache?: string };

export const cfg = {
  url: process.env.UPSTREAM_URL ?? 'http://127.0.0.1:56211/feed',
  redisUrl: process.env.REDIS_URL ?? 'redis://127.0.0.1:56220',
  freshMs: Number(process.env.FRESH_MS ?? 60000),
  breakerOpenMs: Number(process.env.BREAKER_OPEN_MS ?? 30000),
  singleflight: (process.env.SINGLEFLIGHT ?? '1') === '1',
  httplib: process.env.HTTPLIB ?? 'fetch',
  cachelib: process.env.CACHELIB ?? 'ioredis',
};
export const counter = { attempts: 0 }; // instrumentation only

export const filterQuakes = (qs: Quake[], minMag: number) => qs.filter((q) => q.mag >= minMag);

// Validates the GeoJSON at the boundary. Null-magnitude events are skipped (USGS sends them).
export function validateFeed(x: any): { ok: true; quakes: Quake[] } | { ok: false; reason: string } {
  if (x?.type !== 'FeatureCollection' || !Array.isArray(x.features)) return { ok: false, reason: 'not a FeatureCollection' };
  const quakes: Quake[] = [];
  for (const f of x.features) {
    if (f?.properties?.mag === null) continue;
    const c = f?.geometry?.coordinates;
    if (typeof f?.id !== 'string' || typeof f?.properties?.mag !== 'number' || !Array.isArray(c) || c.length < 3)
      return { ok: false, reason: `feature ${f?.id} incomplete` };
    quakes.push({ id: f.id, mag: f.properties.mag, place: String(f.properties.place ?? ''), time: Number(f.properties.time), lon: c[0], lat: c[1], depth: c[2] });
  }
  return { ok: true, quakes };
}

// --- cache adapters (promise API; each error style wraps them) ---
export interface Cache { get(): Promise<Entry | null>; set(e: Entry): Promise<void> }
const KEY = 'quakes:feed';
const withTimeout = <T>(p: Promise<T>, ms = 300) =>
  Promise.race([p, new Promise<never>((_, rej) => setTimeout(() => rej(new Error('cache timeout')), ms).unref())]);

function ioredisCache(): Cache {
  const r = new Redis(cfg.redisUrl, { enableOfflineQueue: false, maxRetriesPerRequest: 1, connectTimeout: 300, retryStrategy: (n) => Math.min(n * 100, 1000) });
  r.on('error', () => {});
  return {
    get: async () => { const s = await withTimeout(r.get(KEY)); return s ? (JSON.parse(s) as Entry) : null; },
    set: async (e) => { await withTimeout(r.set(KEY, JSON.stringify(e), 'EX', 3600)); },
  };
}

function nodeRedisCache(): Cache {
  const c = createClient({ url: cfg.redisUrl, disableOfflineQueue: true, socket: { connectTimeout: 300, reconnectStrategy: (n) => Math.min(n * 100, 1000) } });
  c.on('error', () => {});
  c.connect().catch(() => {});
  return {
    get: async () => { const s = await withTimeout(c.get(KEY)); return s ? (JSON.parse(s) as Entry) : null; },
    set: async (e) => { await withTimeout(c.set(KEY, JSON.stringify(e), { EX: 3600 })); },
  };
}
export const makeCache = (): Cache => (cfg.cachelib === 'noderedis' ? nodeRedisCache() : ioredisCache());

// --- hand-written breaker for the variants whose library has none (neverthrow, Effect) ---
export class Breaker {
  private fails = 0; private openedAt = 0; private probing = false;
  private max = 5; private openMs = cfg.breakerOpenMs;
  allow() {
    if (this.fails < this.max) return true;
    if (Date.now() - this.openedAt >= this.openMs && !this.probing) { this.probing = true; return true; }
    return false;
  }
  record(ok: boolean) {
    this.probing = false;
    if (ok) { this.fails = 0; return; }
    if (++this.fails >= this.max) this.openedAt = Date.now();
  }
}
export const backoffMs = (retryNo: number) => Math.random() * 100 * 2 ** retryNo; // full jitter, base 100 ms
export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
