// Socket.IO (sharded Redis adapter) + BullMQ consumer of the live-push queue (ADR-0032).
import { Server } from "socket.io";
import { Redis } from "ioredis";
import { createShardedAdapter } from "@socket.io/redis-adapter";
import { Worker } from "bullmq";
import { LIVE_PUSH_QUEUE, LivePush } from "@rnb/contracts";
import { config } from "../config.js";
export async function attachLive(httpServer: any, auth: any) {
  const io = new Server(httpServer, { transports: ["websocket"] });
  const pub = new Redis(config.redisUrl), sub = pub.duplicate();
  io.adapter(createShardedAdapter(pub, sub, { subscriptionMode: "dynamic" }));
  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token as string | undefined; const h = new Headers();
    if (token) h.set("authorization", `Bearer ${token}`);
    const s = await auth.api.getSession({ headers: h }).catch(() => null);
    if (!s) return next(new Error("unauthorized")); socket.data.userId = s.user.id; next();
  });
  io.on("connection", async (socket) => { await socket.join(`user:${socket.data.userId}`); socket.emit("ready"); });
  let worker: Worker | undefined;
  if (config.liveConsumer) {
    worker = new Worker(LIVE_PUSH_QUEUE, async (job) => {
      const e = LivePush.parse(job.data);
      io.to(`user:${e.userId}`).emit("alert", { ...e, consumedBy: config.instance, consumedAt: Date.now() });
    }, { connection: new Redis(config.redisUrl, { maxRetriesPerRequest: null }), concurrency: 8 });
  }
  return { io, close: async () => { await worker?.close(); await io.close(); pub.disconnect(); sub.disconnect(); } };
}
