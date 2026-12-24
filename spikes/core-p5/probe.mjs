// bare bullmq against a dead port: which call never resolves?
import { Queue, Worker } from 'bullmq';
const connection = { host: '127.0.0.1', port: 6399 };
const step = async (label, p) => {
  const t = Date.now();
  const r = await Promise.race([p.then(() => 'resolved', (e) => 'rejected ' + e.message), new Promise((s) => setTimeout(() => s('PENDING after 8s'), 8000))]);
  console.log(`${label}: ${r} (${Date.now() - t}ms)`);
};
const mode = process.argv[2];
const o = mode === 'worker' ? new Worker('q', async () => {}, { connection }) : new Queue('q', { connection });
o.on('error', () => {});
if (mode === 'upsert') await step('queue.upsertJobScheduler', o.upsertJobScheduler('x', { every: 500 }));
else await step(`${mode}.close`, o.close());
process.exit(0);
