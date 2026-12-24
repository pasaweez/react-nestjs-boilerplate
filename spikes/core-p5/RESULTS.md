# core-p5: `@nestjs/bullmq` (A) vs own `JobDef` runner (B)

Run on 2026-12-22. Throwaway prototype. Sources in `src/`, raw logs in `logs/`.

## Headline

1. A: spec script without `init()`, Redis down: exits 0.
2. A: spec script with `init()`, Redis down: hangs (killed at 30 s), from two separate causes (Q2).
3. A: two `@Processor` classes on one shared queue compete for all jobs, whatever the job name (about 50/50, 3 of 3). "One processor per feature on `api-schedules`" does not work. It needs one dispatcher, or one queue per processor.
4. B: spec script is unaffected by Redis, with or without `init()`, because it never calls the runner. B's `startJobs` itself also stays pending when Redis is down.

## Versions

| Package | Version |
|---|---|
| @nestjs/core, common, platform-fastify | 12.7.4 (latest) |
| @nestjs/swagger | 12.1.3 (latest) |
| @nestjs/bullmq | 12.0.2 (latest) |
| bullmq | 6.9.0 (latest) |
| ioredis | 6.2.0 (latest) |
| reflect-metadata | 0.2.2 |
| rxjs | 7.8.2 |
| typescript | 6.0.3 (latest is 7.1.2; swagger peer range is `^5.5.0 \|\| ^6.0.0`) |
| Node | 26.15.1 (the repo `.nvmrc` says 24.20.0) |
| pnpm | 10.32.1 |
| Redis | Docker `redis:8`, server 8.12.2 |

Code was compiled with `tsc` and run with `node` (not tsx). "Redis down" = 127.0.0.1:6399, nothing listening. Timeout 30 s. Wall time includes Node start.

## `ioredis` must be a direct dependency (both options)

bullmq 6.9.0 lists `ioredis` as an **optional** peer. First run, without it (`logs/no-ioredis/`):

| Case | Exit | Wall (3 runs) | Note |
|---|---|---|---|
| A, no init | 0, 0, 0 | 450, 262, 272 ms | logs `BullMQ could not load the optional 'ioredis' package`, then `TypeError: Cannot read properties of undefined (reading 'off')` at close |
| A, init | 1, 1, 1 | 266, 263, 261 ms | crashes: unhandled `error` event on Queue |

So without `ioredis`, A's spec script still exits 0 while it logs errors. All numbers below are with `ioredis` installed.

## Q1 and Q2: option A, Redis down

"Refused" = number of `ECONNREFUSED` errors in the log (the harness prints string matches, which is 2 per error).

| Case | Exit | Wall (3 runs) | Refused | Last step reached |
|---|---|---|---|---|
| Q1 no init | 0, 0, 0 | 479, 290, 284 ms | 0 | closed |
| Q1 no init, 5 s pause before close | 0, 0, 0 | 5294, 5301, 5297 ms | 10 | closed |
| Q2 init | killed ×3 | 30014, 30011, 30012 ms | 50 | `created` (init never resolves) |
| Q2 init, no upsert (cleanup still on) | killed ×3 | 30016, 30015, 30018 ms | 50 | `created` |
| Q2 init, no upsert, no cleanup | killed ×3 | 30017, 30014, 30017 ms | 40 | `createDocument` done; `app.close()` never returns |
| Q2 init, `manualRegistration`, no upsert, no cleanup | 0, 0, 0 | 436, 278, 280 ms | not counted | closed |
| Q2 init, `manualRegistration`, upsert and cleanup on | killed ×3 | 30018, 30016, 30017 ms | 30 | `created` |

The zero in Q1 is timing: the script closes a few ms after `create`. A slower document build would log errors but, in the 5 s test, still exit 0.

Log excerpt (Q2 init, `logs/q2-A-init-1.log`):

```
[mark] created @64ms
[Nest] ... LOG [RouterExplorer] Mapped {/health, GET} route +1ms
Error: connect ECONNREFUSED 127.0.0.1:6399
  errno: -61,
  code: 'ECONNREFUSED',
```

Two separate causes:

- **`init()` never resolves**: the prototype's own `onApplicationBootstrap` hooks await queue commands. A bare `queue.upsertJobScheduler` was still pending after 8 s (1 run). `manualRegistration` does not help.
- **`app.close()` never returns** (with those calls off): `onModuleDestroy` awaits `worker.close()`. A bare `worker.close()` after 500 ms of failed connects was pending after 8 s (3 of 3); `queue.close()` resolved in 1-2 ms. `manualRegistration` (no workers) removes this. Which await inside `worker.close()` blocks is **inferred**, see below.

`main.ts` with Redis down (1 run, killed at 15 s): A never reached `listening`; B reached `listening`, then stayed in `startJobs`.

Redis starting late (container started 6 s after boot, 3 runs each): A did not listen before Redis was up, then listened and fired jobs. B listened before Redis was up, then fired jobs. All 6 runs exited 0.

## Q3: valid Redis

| Case | Exit | Wall (3 runs) | New connections per run | Keys written |
|---|---|---|---|---|
| A no init | 0 | 445, 277, 288 ms | 2 | none |
| A init | 0 | 320, 326, 323 ms | 4 | `bull:api-schedules:*`, including `repeat:example-tick` |
| B no init | 0 | 242, 253, 244 ms | 0 | none |
| B init | 0 | 250, 249, 242 ms | 0 | none |

Connections: `total_connections_received` delta (`count.sh`, 3 runs each, same result each time).

- A without init: connections open (one per `registerQueue` call), **no worker starts** (no `bzpopmin` in `CLIENT LIST`).
- A with init: a worker starts (`cmd=bzpopmin`), the spec script writes scheduler keys, and in a run paused 1.5 s before close it **processed jobs** (`fired ExampleProcessor example-tick` ×3).

## Q4: option B, Redis down

| Case | Exit | Wall (3 runs) | Refused |
|---|---|---|---|
| no init | 0, 0, 0 | 370, 224, 222 ms | 0 |
| init | 0, 0, 0 | 224, 224, 228 ms | 0 |
| no init, 5 s pause | 0, 0, 0 | 5238, 5250, 5257 ms | 0 |

## Why (source)

Paths are under `node_modules/`. bullmq is loaded from `dist/cjs`.

**Queues are built during `NestFactory.create`**, because they are factory providers. `@nestjs/bullmq/dist/bull.providers.js:134-138` and `:5-9`:

```js
useFactory: (queueOptions) => {
    ...
    return createQueueAndWorkers({ ...queueOptions, name: queueName }, queueClass, workerClass);
```
```js
const queue = options.backendFactory
    ? new queueClass(queueName, options, options.backendFactory)
    : new queueClass(queueName, options);
```

`bullmq/dist/cjs/classes/queue-base.js:29` calls `this.createBackend();` in the constructor, so the connection starts at once.

**Workers start in `onModuleInit`** (so only with `init()`/`listen()`). `bull.registrar.js:11-16`:

```js
onModuleInit() {
    const extraOptions = this.getModuleExtras();
    if (extraOptions?.manualRegistration) {
        return;
    }
    this.register();
```

`bull.explorer.js:150`: `: new BullExplorer_1._workerClass(queueName, processor, workerOpts);`
`bullmq/.../worker.js:130-131`: `if (this.opts.autorun) { this.run()...`

**`close()` runs shutdown hooks even without `init()`.** `@nestjs/core/nest-application-context.js:157-167`: `runShutdownSequence` awaits `callDestroyHook()` and `callShutdownHook(signal)`; neither is gated on `isInitialized`. So in Q1 the queues are closed by `bull.providers.js:65-69`:

```js
queue.onApplicationShutdown =
    async function () {
        const closeWorkers = workerRefs.map((worker) => worker.close());
        await Promise.all(closeWorkers);
        await this.close();
```

**Why a queue closes while Redis is down.** `redis-connection.js:522-524`:

```js
if (status == 'initializing' || force) {
    // If we have not still connected to Redis, we need to disconnect.
    this._client.disconnect();
```

**Why commands and init wait.** `redis-connection.js:274`: `await RedisConnection.waitUntilReady(this._client);`. ioredis keeps retrying (`retryStrategy`, line 116), so `ready` does not arrive.

**Worker close.** `bull.explorer.js:33-34`: `onModuleDestroy() { return Promise.all(this.workers.map((worker) => worker.close()));`. Non-forced `worker.close()` runs `whenCurrentJobsFinished(false)` (`worker.js:811`), which does (`worker.js:947-949`):

```js
if (this.mainLoopRunning) {
    await this.backend.disconnectBlocking(true);
    await this.mainLoopRunning;
}
```

**Inferred:** the hang is in one of these two awaits. I did not instrument it.

## Q5: removal and stale schedulers

### Removing the example

| | Deleted | Edited |
|---|---|---|
| A | 3 files (`example.module.ts`, `.processor.ts`, `.scheduler.ts`; 31 non-blank lines) | 1 file, 2 lines (import and `imports` entry in `app.module.ts`) |
| B | 1 file (`example.job.ts`, 10 lines) | 1 file, 2 lines (import and array entry in `jobs.ts`) |

Checked with `tsc`: A, deleting the folder gives one error, `app.module.ts(5,31): error TS2307`. B, deleting the file gives one error in `jobs.ts`; after removing the 2 lines it compiles. A's `SchedulesModule` keeps its own `registerQueue`, so nothing else changes. Without it, you would also have to check who else registers the queue (not tested).

These counts assume one processor on `api-schedules` (see headline 3). A second scheduled job in A needs a dispatcher or its own queue. Dispatcher cost was **not measured**.

### Listing registered processors in A

`@nestjs/bullmq` exports map is only `.` and `./package.json`, and `dist/index.js` does not export `BullExplorer` or `BullMetadataAccessor`. I found **no public API** that lists processors or queues. `@Processor` metadata also carries no scheduler ids. The way used here: Nest's `DiscoveryService` plus our own `schedulerIds` property on each scheduler provider.

**Inferred:** a provider that forgets `schedulerIds` has its scheduler removed or not depending on hook order (cleanup runs in `onApplicationBootstrap`, as does the upsert). This order was not tested.

A, `stale-schedulers.ts` (20 lines, plus a 10-line module):

```ts
@Injectable()
export class StaleSchedulers implements OnApplicationBootstrap {
  constructor(
    @InjectQueue(SCHEDULE_QUEUE) private readonly queue: Queue,
    private readonly discovery: DiscoveryService,
  ) {}

  async onApplicationBootstrap() {
    const defined = new Set(
      this.discovery.getProviders().flatMap((w) => w.instance?.schedulerIds ?? []),
    );
    for (const s of await this.queue.getJobSchedulers()) {
      if (!defined.has(s.key)) await this.queue.removeJobScheduler(s.key);
    }
  }
}
```

B, inside `runner.ts` (5 lines):

```ts
const scheduled = queues.get(SCHEDULE_QUEUE)!;
const defined = new Set(jobs.filter((j) => j.queue === SCHEDULE_QUEUE && j.every).map((j) => j.name));
for (const s of await scheduled.getJobSchedulers()) {
  if (!defined.has(s.key)) await scheduled.removeJobScheduler(s.key);
}
```

Both tested with Redis up: seeded `removed-feature`, booted `main`, left only `example-tick` (A 3/3, B 3/3).

## Q6: non-blank lines

Job-related lines only. In `app.module.ts` and `main.ts` only the job lines are counted. `shared/` is excluded from both.

| | Without stale cleanup | With stale cleanup |
|---|---|---|
| A | 35 | 66 |
| B | 48 | 53 |

- A: example module 10 + processor 9 + scheduler 12 + 4 lines in `app.module.ts` = 35. Cleanup adds `SchedulesModule` 10 + `StaleSchedulers` 20 + 1 import = 31.
- B: `job-def.ts` 2 + `runner.ts` 31 (5 of them cleanup) + `example.job.ts` 10 + `jobs.ts` 5 + 5 lines in `main.ts` = 53.

The B runner is 31 lines (the question said about 40). It has no error listeners, shutdown signals, or retry options. Neither prototype is production code.

## Two processors on one queue

`src/two/main.ts`: `AProcessor` and `BProcessor`, both `@Processor('api-schedules')`, 200 jobs (`job-a`, `job-b`).

```
run1 {"BProcessor<-job-a":56,"AProcessor<-job-b":56,"BProcessor<-job-b":44,"AProcessor<-job-a":44}
run2 {"AProcessor<-job-b":45,"BProcessor<-job-a":45,"BProcessor<-job-b":55,"AProcessor<-job-a":55}
run3 {"BProcessor<-job-b":48,"AProcessor<-job-a":47,"BProcessor<-job-a":53,"AProcessor<-job-b":52}
```

## Not tested

- Node 24.20.0, tsx, TypeScript 7, SWC.
- The repo's real `openapi` script and `AppModule`; CI.
- `forRootAsync`, `lazyConnect`, `enableOfflineQueue: false`, `skipWaitingForReady`, `worker.close(true)`, or swapping the module out in the spec script.
- Multiple app instances, Redis restart while running, job retries, graceful shutdown with a job in flight.
- A dispatcher for option A.
- Performance. The "fired" counts in logs depend on run length and boot order; they are not a comparison.
- Ran once only: the `CLIENT LIST` snapshots, the bare queue/worker/upsert probe, and `main.ts` with Redis down.

## Rerun

`node_modules/` and `dist/` were deleted after the run.

```sh
pnpm -C <this folder> install --frozen-lockfile
<this folder>/node_modules/.bin/tsc -p <this folder>/tsconfig.json
sh <this folder>/matrix-down.sh
docker run -d --rm --name core-p5-redis -p 127.0.0.1:6398:6379 redis:8
sh <this folder>/count.sh
```

The test switches `UPSERT` and `CLEANUP` were removed from the sources before the line count. The "no upsert" and "no cleanup" rows need them put back (an early `return` in each hook). `MANUAL` needs `extraOptions: { manualRegistration: true }` in `forRoot`.
