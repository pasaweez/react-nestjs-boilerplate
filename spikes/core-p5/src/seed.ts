import { Queue } from 'bullmq';
import { connection, SCHEDULE_QUEUE } from './shared/redis.js';

const q = new Queue(SCHEDULE_QUEUE, { connection });
if (process.argv[2] === 'seed') await q.upsertJobScheduler('removed-feature', { every: 60000 });
console.log((await q.getJobSchedulers()).map((s) => s.key).sort().join(','));
await q.close();
