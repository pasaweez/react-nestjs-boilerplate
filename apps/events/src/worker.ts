// The worker process: fan-out and the delivery relay. Plain code, not a Nest app.
import { loadWorkerConfig } from './config.ts';
import { startWorker } from './jobs/start-worker.ts';

const stop = startWorker(loadWorkerConfig());
for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.once(signal, () => void stop().then(() => process.exit(0)));
