// Style (b): neverthrow Result. Retry is hand-written (neverthrow has none); breaker is the shared hand-written one.
import { type Result, ResultAsync, err, errAsync, ok } from 'neverthrow';
import { Breaker, backoffMs, cfg, counter, filterQuakes, makeCache, sleep, validateFeed, type Entry, type Reply } from './common.ts';

export type UpstreamErr =
  | { kind: 'timeout' }
  | { kind: 'network'; cause: unknown }
  | { kind: 'status'; status: number }
  | { kind: 'bad_data'; reason: string }
  | { kind: 'circuit_open' };

const retryable = (e: UpstreamErr) => e.kind === 'timeout' || e.kind === 'network' || (e.kind === 'status' && e.status >= 500);
const br = new Breaker();

const attempt = (): ResultAsync<string, UpstreamErr> => {
  counter.attempts++;
  return ResultAsync.fromPromise(
    fetch(cfg.url, { signal: AbortSignal.timeout(2000) }).then(async (r) => ({ status: r.status, text: await r.text() })),
    (e): UpstreamErr => ((e as Error).name === 'TimeoutError' ? { kind: 'timeout' } : { kind: 'network', cause: e }),
  ).andThen(({ status, text }) => (status === 200 ? ok(text) : err<string, UpstreamErr>({ kind: 'status', status })));
};
const guarded = (): ResultAsync<string, UpstreamErr> =>
  br.allow()
    ? attempt().map((t) => (br.record(true), t)).mapErr((e) => (br.record(!retryable(e)), e))
    : errAsync({ kind: 'circuit_open' });
const withRetry = (n = 0): ResultAsync<string, UpstreamErr> =>
  guarded().orElse((e) => (retryable(e) && n < 3 ? ResultAsync.fromSafePromise(sleep(backoffMs(n))).andThen(() => withRetry(n + 1)) : errAsync(e)));

const parse = (text: string): Result<Entry, UpstreamErr> => {
  let json: unknown;
  try { json = JSON.parse(text); } catch (e) { return err({ kind: 'bad_data', reason: String(e) }); }
  const v = validateFeed(json);
  return v.ok ? ok({ fetchedAt: Date.now(), quakes: v.quakes }) : err({ kind: 'bad_data', reason: v.reason });
};

const cache = makeCache();
const load = async (): Promise<Result<Entry, UpstreamErr>> => {
  const r = await withRetry().andThen((t) => parse(t));
  if (r.isOk()) await cache.set(r.value).catch(() => {});
  return r;
};
const inflight = new Map<string, Promise<Result<Entry, UpstreamErr>>>();
const flight = () => inflight.get('feed') ?? (inflight.set('feed', load().finally(() => inflight.delete('feed'))), inflight.get('feed')!);

export async function getRecentQuakes(minMag: number): Promise<Result<{ quakes: ReturnType<typeof filterQuakes>; source: string }, UpstreamErr>> {
  const cached = await cache.get().catch(() => null);
  if (cached && Date.now() - cached.fetchedAt < cfg.freshMs) return ok({ quakes: filterQuakes(cached.quakes, minMag), source: 'hit' });
  const r = await (cfg.singleflight ? flight() : load());
  if (r.isOk()) return ok({ quakes: filterQuakes(r.value.quakes, minMag), source: 'miss' });
  return cached ? ok({ quakes: filterQuakes(cached.quakes, minMag), source: 'stale' }) : err(r.error);
}

const assertNever = (x: never): never => { throw new Error(`unhandled ${JSON.stringify(x)}`); };
export function toHttp(e: UpstreamErr): Reply {
  switch (e.kind) {
    case 'timeout': return { status: 503, body: { code: 'UPSTREAM_TIMEOUT' } };
    case 'bad_data': return { status: 502, body: { code: 'UPSTREAM_BAD_DATA', message: e.reason } };
    case 'network': case 'status': case 'circuit_open': return { status: 502, body: { code: 'UPSTREAM_ERROR' } };
    default: return assertNever(e);
  }
}
export const handle = async (minMag: number): Promise<Reply> =>
  (await getRecentQuakes(minMag)).match((r): Reply => ({ status: 200, body: { quakes: r.quakes }, cache: r.source }), toHttp);
