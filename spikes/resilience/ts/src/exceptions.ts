// Style (a): exceptions + one error-mapping function. HTTP: fetch+cockatiel, or ky (HTTPLIB=ky).
import { BrokenCircuitError, ConsecutiveBreaker, ExponentialBackoff, circuitBreaker, handleAll, handleWhen, retry, wrap } from 'cockatiel';
import ky, { HTTPError, TimeoutError } from 'ky';
import { cfg, counter, filterQuakes, makeCache, validateFeed, type Entry, type Reply } from './common.ts';

import { CircuitOpen, UpstreamBadData, UpstreamError, UpstreamNetwork, UpstreamStatus, UpstreamTimeout } from './errors.ts';
export * from './errors.ts';

const retryable = (e: unknown) => e instanceof UpstreamTimeout || e instanceof UpstreamNetwork || (e instanceof UpstreamStatus && e.status >= 500);

// --- fetch + cockatiel: one attempt, then retry(breaker(attempt)) ---
async function attempt(): Promise<string> {
  counter.attempts++;
  try {
    const res = await fetch(cfg.url, { signal: AbortSignal.timeout(2000) });
    if (res.status !== 200) { await res.body?.cancel(); throw new UpstreamStatus(res.status); }
    return await res.text();
  } catch (e) {
    if (e instanceof UpstreamError) throw e;
    throw (e as Error).name === 'TimeoutError' ? new UpstreamTimeout() : new UpstreamNetwork('network', { cause: e });
  }
}
const policy = wrap(
  retry(handleWhen(retryable), { maxAttempts: 3, backoff: new ExponentialBackoff({ initialDelay: 100, maxDelay: 2000 }) }), // default generator: decorrelated jitter
  circuitBreaker(handleWhen(retryable), { halfOpenAfter: cfg.breakerOpenMs, breaker: new ConsecutiveBreaker(5) }),
);
const fetchCockatiel = () => policy.execute(attempt).catch((e) => { throw e instanceof BrokenCircuitError ? new CircuitOpen() : e; });

// --- ky: built-in retry/timeout; breaker via cockatiel inside ky's custom fetch so it counts attempts ---
const kyBreaker = circuitBreaker(handleAll.orWhenResult((r) => (r as Response).status >= 500), { halfOpenAfter: cfg.breakerOpenMs, breaker: new ConsecutiveBreaker(5) });
const client = ky.create({
  timeout: 2000,
  retry: { limit: 3, methods: ['get'], statusCodes: [500, 502, 503, 504], retryOnTimeout: true, jitter: true, backoffLimit: 2000, delay: (n) => 100 * 2 ** (n - 1) },
  fetch: (input: any, init: any) => kyBreaker.execute(() => { counter.attempts++; return fetch(input, init); }),
});
async function fetchKy(): Promise<string> {
  try { return await client.get(cfg.url).text(); } catch (e) {
    if (e instanceof HTTPError) throw new UpstreamStatus(e.response.status);
    if (e instanceof TimeoutError) throw new UpstreamTimeout();
    if (e instanceof BrokenCircuitError) throw new CircuitOpen();
    throw new UpstreamNetwork('network', { cause: e });
  }
}

// --- axios variants live in http-axios.ts / http-nestaxios.ts (loaded only when selected) ---
const external: (() => Promise<string>) | null =
  cfg.httplib === 'axios' ? (await import('./http-axios.ts')).makeFetchAxios('http')
  : cfg.httplib === 'axios-fetch' ? (await import('./http-axios.ts')).makeFetchAxios('fetch')
  : cfg.httplib === 'nest-axios' ? (await import('./http-nestaxios.ts')).fetchNestAxios
  : cfg.httplib === 'nest-http-client' ? (await import('./http-nesthc.ts')).fetchNestHttpClient
  : null;

// --- service ---
const cache = makeCache();
const inflight = new Map<string, Promise<Entry>>();
async function load(): Promise<Entry> {
  const text = await (external ? external() : cfg.httplib === 'ky' ? fetchKy() : fetchCockatiel());
  let json: unknown;
  try { json = JSON.parse(text); } catch (e) { throw new UpstreamBadData('invalid JSON', { cause: e }); }
  const v = validateFeed(json);
  if (!v.ok) throw new UpstreamBadData(v.reason);
  const entry = { fetchedAt: Date.now(), quakes: v.quakes };
  await cache.set(entry).catch(() => {});
  return entry;
}
const flight = () => inflight.get('feed') ?? (inflight.set('feed', load().finally(() => inflight.delete('feed'))), inflight.get('feed')!);

export async function getRecentQuakes(minMag: number) {
  const cached = await cache.get().catch(() => null);
  if (cached && Date.now() - cached.fetchedAt < cfg.freshMs) return { quakes: filterQuakes(cached.quakes, minMag), source: 'hit' };
  try {
    const e = await (cfg.singleflight ? flight() : load());
    return { quakes: filterQuakes(e.quakes, minMag), source: 'miss' };
  } catch (err) {
    if (cached) return { quakes: filterQuakes(cached.quakes, minMag), source: 'stale' };
    throw err;
  }
}

// --- the one error-mapping middleware ---
function toHttp(e: unknown): Reply {
  if (e instanceof UpstreamTimeout) return { status: 503, body: { code: 'UPSTREAM_TIMEOUT', message: e.message } };
  if (e instanceof UpstreamBadData) return { status: 502, body: { code: 'UPSTREAM_BAD_DATA', message: e.message } };
  if (e instanceof UpstreamError) return { status: 502, body: { code: 'UPSTREAM_ERROR', message: e.message } };
  return { status: 500, body: { code: 'INTERNAL', message: 'unexpected' } };
}
export const handle = async (minMag: number): Promise<Reply> => {
  try { const r = await getRecentQuakes(minMag); return { status: 200, body: { quakes: r.quakes }, cache: r.source }; } catch (e) { return toHttp(e); }
};
