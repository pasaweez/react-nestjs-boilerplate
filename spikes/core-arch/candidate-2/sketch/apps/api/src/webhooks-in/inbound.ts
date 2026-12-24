/**
 * Core inbound webhook helper (Standard Webhooks verify + dedup). E6 is its first user.
 * Verify on `req.rawBody` (P3: re-serialized JSON fails verify). Dedup row and side effect share one tx.
 */
import type { Tx } from '../db/db.js';

/** Per-route body caps, read by the onRoute hook in app.ts. An example adds its route here at module load. */
export const routeBodyLimits = new Map<string, number>();

export type Verified<T> = { readonly webhookId: string; readonly payload: T };

/**
 * Throws UnauthorizedException on: missing headers, bad signature, any of `secrets` fails, timestamp
 * outside 300 s (fixed in the lib), missing rawBody (wrong content-type). `parse` runs after verify.
 */
export function verifyInbound<T>(_rawBody: Buffer | undefined, _headers: Record<string, unknown>, _secrets: readonly string[], _parse: (u: unknown) => T): Verified<T> {
  throw new Error('not implemented');
}

/**
 * INSERT INTO "ProcessedWebhook" ... ON CONFLICT DO NOTHING inside the caller's tx.
 * 'duplicate' -> caller returns 200 and writes nothing (10 concurrent repeats: 1 side effect, security.md 3.2).
 * Lives in processed-webhook.prisma-repository.ts; shown here for the signature.
 */
export declare function recordOnce(tx: Tx, webhookId: string, sender: string): Promise<'new' | 'duplicate'>;
