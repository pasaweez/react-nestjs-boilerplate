// B. @nestjs/throttler on Nest 12 + Fastify. STORAGE=redis|memory, TRUST_PROXY=false|true|<ip list>, INSTANCE=<name>, PORT.
import "reflect-metadata";
import { Controller, Get, Module, Req, Res } from "@nestjs/common";
import { NestFactory, APP_GUARD } from "@nestjs/core";
import { FastifyAdapter } from "@nestjs/platform-fastify";
import { ThrottlerGuard, ThrottlerModule, SkipThrottle } from "@nestjs/throttler";
import { ThrottlerStorageRedisService } from "@nest-lab/throttler-storage-redis";
import { Redis } from "ioredis";

const INSTANCE = process.env.INSTANCE ?? "a";
const storage = process.env.STORAGE === "redis" ? new ThrottlerStorageRedisService(new Redis({ port: Number(process.env.REDIS_PORT ?? 57500), keyPrefix: process.env.REDIS_PREFIX ?? "" })) : undefined; // undefined = in-memory default

@Controller()
class PublicController {
  @Get("v1/public/ping") ping(@Req() req: any, @Res({ passthrough: true }) res: any) { res.header("x-instance", INSTANCE); return { instance: INSTANCE, ip: req.ip }; }
  @SkipThrottle() @Get("healthz") health() { return "ok"; }
}
@Module({
  imports: [ThrottlerModule.forRoot({ throttlers: [{ ttl: 10_000, limit: 10 }], ...(storage ? { storage } : {}) })],
  controllers: [PublicController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
class AppModule {}

const tp = process.env.TRUST_PROXY ?? "false";
const app = await NestFactory.create(AppModule, new FastifyAdapter({ logger: false, trustProxy: tp === "false" ? false : tp === "true" ? true : /^\d+$/.test(tp) ? (Number(tp) as any) : tp }), { logger: ["error", "warn"] });
await app.listen(Number(process.env.PORT), "127.0.0.1");
console.log("ready", INSTANCE, process.env.PORT);
