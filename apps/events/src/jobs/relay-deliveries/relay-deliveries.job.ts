import { sendWebhook, ssrfDispatcher, type Resolve } from '@repo/nest-common';
import { setTimeout as sleep } from 'node:timers/promises';
import { nextState } from '../../deliveries/attempt.ts';
import type {
  ClaimedDelivery,
  DeliveriesRepository,
} from '../../deliveries/deliveries.repository.ts';

/** A test gets one attempt: the user sees the failure and tests again. */
const TEST_SCHEDULE: readonly number[] = [0];
/** Longer than the DNS lookup plus the 15 s send timeout. */
export const LEASE_MS = 60_000;
/** Separate claim loops, so one slow receiver does not hold up the others. */
const SENDERS = 10;

export interface RelayOptions {
  schedule?: readonly number[];
  pollMs?: number;
  resolve?: Resolve;
  /** Test only (see `ssrfDispatcher`). */
  allowIps?: readonly string[];
}

export function startRelay(
  deliveries: DeliveriesRepository,
  { schedule, pollMs = 1_000, resolve, allowIps }: RelayOptions = {},
) {
  const dispatcher = ssrfDispatcher(resolve, allowIps);
  const stopping = new AbortController();

  async function deliver(claimed: ClaimedDelivery) {
    const { endpoint } = claimed;
    const result = endpoint.active
      ? await sendWebhook({
          url: endpoint.url,
          webhookId: claimed.webhookId,
          body: JSON.stringify(claimed.payload),
          secrets: endpoint.secrets,
          dispatcher,
          resolve,
          allowIps,
        })
      : { statusCode: null, error: 'endpoint_disabled', ms: 0 };
    const now = new Date();
    const stored = await deliveries.finish(
      claimed,
      { at: now.toISOString(), ...result },
      endpoint.active
        ? nextState(
            claimed.attempts,
            result.statusCode,
            now,
            claimed.eventType === 'webhook.test' ? TEST_SCHEDULE : schedule,
          )
        : { status: 'dead', disableEndpoint: false },
    );
    if (!stored) console.warn(`relay: lost the claim on ${claimed.webhookId}`);
  }

  async function loop() {
    while (!stopping.signal.aborted) {
      try {
        const claimed = await deliveries.claimOne(new Date(), LEASE_MS);
        if (claimed) {
          await deliver(claimed);
          continue;
        }
      } catch (error) {
        // One bad row or a database outage must not end the loop. The lease gives the row back.
        console.error(`relay: ${(error as Error).message}`);
      }
      await sleep(pollMs, undefined, { signal: stopping.signal }).catch(
        () => {},
      );
    }
  }

  const loops = Array.from({ length: SENDERS }, loop);
  /** Lets the sends in flight end. */
  return async () => {
    stopping.abort();
    await Promise.all(loops);
    await dispatcher.close();
  };
}
