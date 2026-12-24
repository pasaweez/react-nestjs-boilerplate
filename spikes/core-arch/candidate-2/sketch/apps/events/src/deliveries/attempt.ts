/**
 * Delivery state machine, pure. The sender (worker) only performs I/O around it.
 * States: pending -> delivered | dead; pending -> pending (next attempt). Terminal states never change.
 */

/** Standard Webhooks example schedule (SPEC K3): immediately, 5 s, 5 min, 30 min, 2 h, 5 h, 10 h, 14 h, 20 h, 24 h. */
export const RETRY_SCHEDULE_MS = [0, 5e3, 300e3, 1_800e3, 7_200e3, 18_000e3, 36_000e3, 50_400e3, 72_000e3, 86_400e3] as const;
/** Longer than the 15 s send timeout plus the DNS lookup; api's 5 s lease would let two senders overlap. */
export const DELIVERY_LEASE_MS = 60_000;
export const SEND_TIMEOUT_MS = 15_000;

export type AttemptOutcome =
  | { kind: 'http'; status: number; ms: number }
  | { kind: 'error'; error: 'blocked_ip' | 'timeout' | 'connect' | 'unresolvable' | 'redirect' | 'scheme' | 'credentials'; ms: number };

export type NextState =
  | { status: 'delivered' }
  | { status: 'pending'; nextAttemptAt: Date }
  | { status: 'dead'; disableEndpoint: boolean };

/**
 * attemptsBefore = attempts already made (0 on the first send).
 * 2xx -> delivered. 410 -> dead + disable endpoint (SPEC K3). blocked_ip/scheme/credentials -> dead (SSRF,
 * no retry). Anything else -> next slot of `schedule`, or dead when the schedule is used up.
 * `schedule` is a parameter so the "Receiver down, then up" test passes a shortened one.
 */
export function nextState(attemptsBefore: number, outcome: AttemptOutcome, now: Date, schedule: readonly number[] = RETRY_SCHEDULE_MS): NextState {
  if (outcome.kind === 'http' && outcome.status >= 200 && outcome.status < 300) return { status: 'delivered' };
  if (outcome.kind === 'http' && outcome.status === 410) return { status: 'dead', disableEndpoint: true };
  if (outcome.kind === 'error' && (outcome.error === 'blocked_ip' || outcome.error === 'scheme' || outcome.error === 'credentials'))
    return { status: 'dead', disableEndpoint: false };
  const next = schedule[attemptsBefore + 1];
  if (next === undefined) return { status: 'dead', disableEndpoint: false };
  return { status: 'pending', nextAttemptAt: new Date(+now + next) };
}

export interface ClaimedDelivery {
  readonly id: string;
  readonly claimToken: string;
  readonly webhookId: string;
  readonly attempts: number;
  readonly payload: unknown;
  readonly endpoint: { readonly id: string; readonly url: string; readonly secrets: readonly string[]; readonly active: boolean };
}

/**
 * Store (deliveries.prisma-repository.ts), Mongo claim tested 0 duplicates in 20/20 (outbox-mongo 3.3):
 *   claimOne(now): findFirst { status: 'pending', nextAttemptAt <= now, lockedUntil <= now }
 *                  then updateMany { where: same + id, data: { lockedUntil: now + LEASE, claimToken: uuid } }; count 1 = ours
 *   finish(claimed, entry, next): updateMany where { id, claimToken } -> push attemptLog (max 10 entries),
 *                  attempts + 1, status/nextAttemptAt/deliveredAt; if next.disableEndpoint: endpoint.active=false, disabledAt=now
 *   A finish that matches 0 rows (lease lost) is logged and dropped.
 */
export interface DeliveryStore {
  claimOne(now: Date): Promise<ClaimedDelivery | null>;
  finish(d: ClaimedDelivery, entry: { at: Date; statusCode: number | null; error: string | null; ms: number }, next: NextState): Promise<boolean>;
}
