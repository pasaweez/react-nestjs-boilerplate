import type { NextState } from './attempt.ts';

export interface NewDelivery {
  webhookId: string;
  eventId: string;
  eventType: string;
  eventKey: string;
  endpointId: string;
  ownerId: string;
  /** The webhook body. */
  payload: { type: string; timestamp: string; data: unknown };
}

export interface AttemptEntry {
  at: string;
  statusCode: number | null;
  error: string | null;
  ms: number;
}

export interface ClaimedDelivery {
  id: string;
  claimToken: string;
  webhookId: string;
  eventType: string;
  attempts: number;
  payload: unknown;
  attemptLog: unknown[];
  endpoint: { id: string; url: string; secrets: string[]; active: boolean };
}

/** What the owner may see: no payload, no claim token. */
export interface ListedDelivery {
  id: string;
  eventType: string;
  status: 'pending' | 'delivered' | 'dead';
  attempts: number;
  createdAt: Date;
  deliveredAt: Date | null;
  attemptLog: AttemptEntry[];
}

export interface DeliveriesRepository {
  /** Newest first. The caller checks who owns the endpoint. */
  listNewest(endpointId: string, limit: number): Promise<ListedDelivery[]>;
  /** Active endpoints of this owner that subscribe to the type. */
  subscribedEndpointIds(ownerId: string, eventType: string): Promise<string[]>;
  /** False when this event already has a delivery for this endpoint. */
  insert(delivery: NewDelivery): Promise<boolean>;
  /** True while a `webhook.test` delivery for this endpoint is not delivered or dead. */
  hasPendingTest(endpointId: string): Promise<boolean>;
  /** Leases one due delivery, or null when none is due. */
  claimOne(now: Date, leaseMs: number): Promise<ClaimedDelivery | null>;
  /** False when the claim was lost. A dead state with `disableEndpoint` disables the endpoint. */
  finish(
    claimed: ClaimedDelivery,
    entry: AttemptEntry,
    next: NextState,
  ): Promise<boolean>;
  /** Deletes delivered and dead rows created before `before`. Pending rows stay. */
  deleteFinishedBefore(before: Date): Promise<number>;
}

export const DELIVERIES_REPOSITORY = Symbol('DELIVERIES_REPOSITORY');
