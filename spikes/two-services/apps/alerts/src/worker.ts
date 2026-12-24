// Worker entry of the alerts app (ADR-0026): evaluate-rules consumer + outbox relay loop. Same image, same Prisma 6 client as main.ts.
import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { Module } from "@nestjs/common";
import { Queue, Worker } from "bullmq";
import { Redis } from "ioredis";
import { EVALUATE_QUEUE, LIVE_PUSH_QUEUE } from "@rnb/contracts";
import { DataModule } from "./outbox/outbox.module.js";
import { EvaluateRules } from "./jobs/evaluate-rules/evaluate-rules.processor.js";
import { RelayOutbox } from "./jobs/relay-outbox/relay-outbox.processor.js";
import { config } from "./config.js";
@Module({ imports: [DataModule], providers: [EvaluateRules, RelayOutbox] })
class WorkerModule {}
const ctx = await NestFactory.createApplicationContext(WorkerModule, { logger: ["error", "warn"] });
const evaluate = ctx.get(EvaluateRules), relay = ctx.get(RelayOutbox);
const conn = () => new Redis(config.redisUrl, { maxRetriesPerRequest: null });
const livePush = new Queue(LIVE_PUSH_QUEUE, { connection: conn() });
const worker = new Worker(EVALUATE_QUEUE, (job) => evaluate.handle(job.data, livePush), { connection: conn(), concurrency: 8 });
let stop = false;
(async () => { while (!stop) { const busy = await relay.tick().catch((e) => (console.error("relay", e?.code ?? e), false)); if (!busy) await new Promise((r) => setTimeout(r, config.relayPollMs)); } })();
console.log("ready worker");
process.on("SIGTERM", async () => { stop = true; await worker.close(); await livePush.close(); await ctx.close(); process.exit(0); });
