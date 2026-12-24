/**
 * events worker entry (same image as events HTTP). No Nest: two plain loops over two stores.
 * Prisma 6 client + ioredis + two BullMQ workers. Every step is idempotent.
 *
 *   fan-out-event consumer (concurrency 8):
 *     plan = planFanOut(job.data)
 *     if plan.kind === 'skip': log; return                      // job completes, no retry loop on a removed type
 *     ids = await deliveries.activeEndpointIds(plan.filter)
 *     await deliveries.insertIgnoringDuplicates(plan.build(ids)) // per-row create, P2002 = already done; no tx
 *
 *   relay-deliveries tick (events-schedules queue, every 1 s), drains up to 200 per tick:
 *     loop: d = await store.claimOne(now); if !d break
 *       if !d.endpoint.active: finish(d, {error:'endpoint_disabled'}, { status:'dead', disableEndpoint:false }); continue
 *       r = await sendWebhook(d.endpoint.url, d.webhookId, d.payload, d.endpoint.secrets, { timeoutMs: SEND_TIMEOUT_MS })
 *       await store.finish(d, entryOf(r), nextState(d.attempts, r, new Date(), config.retrySchedule))
 *     Sends run with concurrency N (config), each with its own claim; the lease (60 s) > timeout (15 s).
 *
 * On boot and on every ioredis 'ready': upsert the `relay-deliveries` scheduler (K6 "Container restart").
 */
import { loadEventsConfig } from './config.js';

export async function main(): Promise<void> {
  void loadEventsConfig;
  throw new Error('not implemented');
}

void main();
