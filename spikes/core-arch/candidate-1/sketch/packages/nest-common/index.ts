// packages/nest-common/src: filter.ts, redis.ts, webhook-signature.ts, http-client.ts
/** space-separated signature per secret (rotation) */
export function signWebhook(secrets: string[], id: string, at: Date, body: string): Record<'webhook-id' | 'webhook-timestamp' | 'webhook-signature', string> {
  throw new Error('not implemented');
}
export function verifyWebhook(secrets: string[], rawBody: Buffer, headers: Record<string, string>): unknown {
  throw new Error('not implemented');
}
/** DomainError(code, status) -> { code, message }. Each app extends the base. */
export declare class DomainExceptionFilter {}
/** REDIS token: one ioredis client factory (maxRetriesPerRequest: null for BullMQ workers) */
export declare class RedisModule {}
// http-client.ts (timeout, attempts, breaker, single-flight): first user is E2, so it is written with E2.
/** thrown by services; the filter maps it */
export declare class DomainError extends Error {
  constructor(code: string, status: number);
}
