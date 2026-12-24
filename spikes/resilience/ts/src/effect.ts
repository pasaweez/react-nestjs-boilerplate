// Style (c): Effect v4. Retry/timeout/single-flight are built in; Effect has no circuit breaker, so the shared hand-written one is used.
import { Cache, Data, Duration, Effect, Schedule } from 'effect';
import { Breaker, cfg, counter, filterQuakes, makeCache, validateFeed, type Entry, type Reply } from './common.ts';

class UpstreamTimeout extends Data.TaggedError('UpstreamTimeout')<{}> {}
class UpstreamNetwork extends Data.TaggedError('UpstreamNetwork')<{ cause: unknown }> {}
class UpstreamStatus extends Data.TaggedError('UpstreamStatus')<{ status: number }> {}
class UpstreamBadData extends Data.TaggedError('UpstreamBadData')<{ reason: string }> {}
class CircuitOpen extends Data.TaggedError('CircuitOpen')<{}> {}
type UpstreamErr = UpstreamTimeout | UpstreamNetwork | UpstreamStatus | UpstreamBadData | CircuitOpen;

const retryable = (e: UpstreamErr) => e._tag === 'UpstreamTimeout' || e._tag === 'UpstreamNetwork' || (e._tag === 'UpstreamStatus' && e.status >= 500);
const br = new Breaker();

const attempt = Effect.suspend(() => {
  counter.attempts++;
  return Effect.tryPromise({
    try: (signal) => fetch(cfg.url, { signal: AbortSignal.any([signal, AbortSignal.timeout(2000)]) }).then(async (r) => ({ status: r.status, text: await r.text() })),
    catch: (e): UpstreamErr => ((e as Error).name === 'TimeoutError' ? new UpstreamTimeout() : new UpstreamNetwork({ cause: e })),
  });
}).pipe(Effect.flatMap(({ status, text }) => (status === 200 ? Effect.succeed(text) : Effect.fail(new UpstreamStatus({ status })))));

const guarded = Effect.suspend(() =>
  br.allow()
    ? attempt.pipe(Effect.tap(() => Effect.sync(() => br.record(true))), Effect.tapError((e) => Effect.sync(() => br.record(!retryable(e)))))
    : Effect.fail(new CircuitOpen()),
);
const withRetry = guarded.pipe(Effect.retry({ while: retryable, times: 3, schedule: Schedule.exponential(100).pipe(Schedule.jittered) }));

const parse = (text: string): Effect.Effect<Entry, UpstreamBadData> =>
  Effect.try({ try: () => JSON.parse(text), catch: (e) => new UpstreamBadData({ reason: String(e) }) }).pipe(
    Effect.flatMap((json) => { const v = validateFeed(json); return v.ok ? Effect.succeed({ fetchedAt: Date.now(), quakes: v.quakes }) : Effect.fail(new UpstreamBadData({ reason: v.reason })); }),
  );

const cache = makeCache();
const load = withRetry.pipe(
  Effect.flatMap(parse),
  Effect.tap((e) => Effect.promise(() => cache.set(e).catch(() => {}))),
);
// Single-flight via Effect's Cache: concurrent gets for one key share one lookup; TTL 0 so results are not kept.
const flight = Effect.runSync(Cache.make<string, Entry, UpstreamErr>({ capacity: 1, timeToLive: Duration.millis(0), lookup: () => load }));

const getRecentQuakes = (minMag: number) =>
  Effect.gen(function* () {
    const cached = yield* Effect.promise(() => cache.get().catch(() => null));
    if (cached && Date.now() - cached.fetchedAt < cfg.freshMs) return { quakes: filterQuakes(cached.quakes, minMag), source: 'hit' };
    const r = yield* (cfg.singleflight ? Cache.get(flight, 'feed') : load).pipe(
      Effect.map((e) => ({ quakes: filterQuakes(e.quakes, minMag), source: 'miss' })),
      Effect.catch((e) => (cached ? Effect.succeed({ quakes: filterQuakes(cached.quakes, minMag), source: 'stale' }) : Effect.fail(e))),
    );
    return r;
  });

export const handle = (minMag: number): Promise<Reply> => {
  const handled: Effect.Effect<Reply, never> = getRecentQuakes(minMag).pipe(
    Effect.map((r): Reply => ({ status: 200, body: { quakes: r.quakes }, cache: r.source })),
    Effect.catchTags({
      UpstreamTimeout: () => Effect.succeed<Reply>({ status: 503, body: { code: 'UPSTREAM_TIMEOUT' } }),
      UpstreamBadData: (e) => Effect.succeed<Reply>({ status: 502, body: { code: 'UPSTREAM_BAD_DATA', message: e.reason } }),
      UpstreamNetwork: () => Effect.succeed<Reply>({ status: 502, body: { code: 'UPSTREAM_ERROR' } }),
      UpstreamStatus: () => Effect.succeed<Reply>({ status: 502, body: { code: 'UPSTREAM_ERROR' } }),
      CircuitOpen: () => Effect.succeed<Reply>({ status: 502, body: { code: 'UPSTREAM_ERROR' } }),
    }),
  );
  return Effect.runPromise(handled);
};
