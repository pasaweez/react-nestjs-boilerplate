import { createDb } from '@rnb/db';
import { buildApp } from '../api/src/app';
import { createWorker } from '../worker/src/main';

export async function makeHarness() {
  const db = createDb();
  const app = buildApp(db);
  await app.ready();
  const worker = createWorker(db);
  return {
    inject: (opts: any) => app.inject(opts) as Promise<{ statusCode: number; json(): any }>,
    db: db as any,
    runJob: (name: string, payload: unknown) => worker.runJob(name, payload) as Promise<any>,
  };
}
