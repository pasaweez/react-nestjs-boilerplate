// apps/events/src/{endpoints,deliveries}/  and  src/jobs/{fan-out-event,relay-deliveries}/  and src/worker.ts
import type { FanOutJob } from '@repo/schemas';

export interface Endpoint {
  id: string;
  ownerId: string;
  url: string;
  secrets: string[];
  eventTypes: string[];
  disabledAt: Date | null;
}
export interface ClaimedDelivery {
  id: string;
  webhookId: string;
  endpointId: string;
  body: unknown;
  attempts: number;
  lease: Date; // the lockedUntil value this worker wrote
}
export type Outcome = { kind: 'ok'; status: number } | { kind: 'gone' } | { kind: 'failed'; status?: number; error: string };
export type Next =
  | { status: 'delivered' }
  | { status: 'pending'; nextAttemptAt: Date }
  | { status: 'dead'; disableEndpoint: boolean };

/** immediately, 5s, 5m, 30m, 2h, 5h, 10h, 14h, 20h, 24h: delay BEFORE attempt n. Config can shorten it for tests. */
export const RETRY_DELAYS_S = [0, 5, 300, 1800, 7200, 18000, 36000, 50400, 72000, 86400] as const;

/** Pure state machine. ok->delivered; gone(410)->dead+disable; failed->next delay, or dead after the last. 3xx is failed. */
export function next(attemptsDone: number, outcome: Outcome, now: Date, delays: readonly number[]): Next {
  throw new Error('not implemented');
}

export const DELIVERIES_REPOSITORY = Symbol('DeliveriesRepository');
export interface DeliveriesRepository {
  /** One $transaction, retry on P2034; P2002 caught OUTSIDE the tx and reported as 'duplicate'. */
  fanOut(job: FanOutJob, endpoints: Endpoint[]): Promise<'written' | 'duplicate'>;
  createTest(endpoint: Endpoint): Promise<void>; // eventKey webhook.test:<uuid>, body built from webhookTest
  /**
   * findFirst(status pending, nextAttemptAt <= now, lockedUntil < now) then updateMany on the same conditions + id.
   * Losing that race (count 0) tries the next; null only when findFirst finds nothing.
   * Lease 60 s, longer than one 15 s send. One claim covers one send.
   */
  claim(now: Date, leaseMs: number): Promise<ClaimedDelivery | null>;
  /** updateMany where lockedUntil = lease; a lost lease writes nothing */
  settle(d: ClaimedDelivery, attempt: { at: Date; statusCode?: number; error?: string; ms: number }, next: Next): Promise<void>;
}

/** consumer of 'fan-out-event': parse job with fanOutJob, endpoints = subscribed(ownerId, body.type), fanOut */
export declare class FanOutProcessor {
  process(job: { data: unknown }): Promise<void>;
}
/** 'relay-deliveries' scheduler, every 1 s. 10 loops, each: claim ONE, send, settle, repeat (max 5 per loop per tick).
 *  Never claim a batch ahead: queued rows would outlive their lease and be sent twice. */
export declare class DeliveryRelayProcessor {
  process(): Promise<void>;
}
// sender.ts: assertWebhookUrl(url) -> undici fetch(url, { dispatcher: ssrfDispatcher(), redirect: 'error',
//   signal: AbortSignal.timeout(15_000), headers: signWebhook(secrets, webhookId, now, raw), body: raw })
// worker.ts: NestFactory.createApplicationContext(WorkerModule) + node:http /health on a worker port.
// main.ts: HTTP app; APP_GUARD InternalTokenGuard on every route but /health. No examples.ts: events has no examples.
// A claimed delivery whose endpoint is missing or disabled settles as dead without a send.
// Deleting an endpoint also deletes its pending deliveries. At most 5 endpoints per owner.
