export const config = {
  port: Number(process.env.PORT ?? 57612),
  redisUrl: process.env.REDIS_URL ?? "redis://127.0.0.1:57601",
  internalToken: process.env.INTERNAL_TOKEN ?? "dev-internal-token",
  leaseMs: Number(process.env.LEASE_MS ?? 5000),
  relayPollMs: Number(process.env.RELAY_POLL_MS ?? 100),
};
