// Test helper: one events worker process. It may use local receivers on 127.0.0.1.
import { subscribe } from 'node:diagnostics_channel';
import { parseWorkerConfig } from '../../../apps/events/src/config.ts';
import { startWorker } from '../../../apps/events/src/jobs/start-worker.ts';

let requests = 0;
subscribe('undici:request:create', () => requests++);
const stop = startWorker(parseWorkerConfig(process.env), {
  allowIps: ['127.0.0.1'],
  pollMs: 100,
});
console.log('READY');
process.stdin.once('data', () => {
  void stop().then(() => {
    console.log(`RESULT ${requests}`);
    process.exit(0);
  });
});
