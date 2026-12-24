// The only reader of process.env.
export const config = {
  port: Number(process.env.PORT ?? 57611),
  instance: process.env.INSTANCE ?? "A",
  baseUrl: process.env.API_URL ?? "http://localhost:57611",
  mcpResource: process.env.MCP_RESOURCE ?? "http://localhost:57613/mcp",
  redisUrl: process.env.REDIS_URL ?? "redis://127.0.0.1:57601",
  internalToken: process.env.INTERNAL_TOKEN ?? "dev-internal-token",
  databaseUrl: process.env.DATABASE_URL ?? "file:./data/api.db",
  liveConsumer: process.env.LIVE_CONSUMER !== "0",
  secret: process.env.BA_SECRET ?? "spike-secret-spike-secret-spike-secret-0123456789",
};
