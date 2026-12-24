import { Queue, Worker } from 'bullmq';
const connection = { host: '127.0.0.1', port: 6399 };
for (const [label, make] of [['worker', () => new Worker('q', async () => {}, { connection })], ['queue', () => new Queue('q', { connection })]]) {
  const o = make();
  o.on('error', () => {});
  await new Promise((s) => setTimeout(s, 500));
  const t = Date.now();
  const r = await Promise.race([o.close().then(() => 'resolved'), new Promise((s) => setTimeout(() => s('PENDING after 8s'), 8000))]);
  console.log(`${label}.close after 500ms of failed connects: ${r} (${Date.now() - t}ms)`);
}
process.exit(0);
