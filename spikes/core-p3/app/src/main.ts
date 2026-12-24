import "reflect-metadata";
import { Module, StandardSchemaValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { apiReference } from "@scalar/nestjs-api-reference";
import { writeFileSync, mkdirSync } from "node:fs";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "@better-auth/prisma-adapter";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "./generated/prisma/client.js";
import { AUTH, AppController, AuthController, DecoratorHooksController } from "./controllers.js";
import { buildDocument } from "./docs.js";

const PORT = Number(process.env.PORT ?? 57803);
const prisma = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: "file:./dev.db" }) });
const auth = betterAuth({
  baseURL: `http://localhost:${PORT}`, secret: "core-p3-throwaway-secret-core-p3-throwaway",
  database: prismaAdapter(prisma, { provider: "sqlite" }),
  emailAndPassword: { enabled: true }, rateLimit: { enabled: false },
});

const decorator = process.env.DECORATOR === "1";
@Module({ controllers: [AuthController, AppController, ...(decorator ? [DecoratorHooksController] : [])], providers: [{ provide: AUTH, useValue: auth }] })
class AppModule {}

const adapter = new FastifyAdapter({ logger: false, bodyLimit: Number(process.env.BODY_LIMIT ?? 65536) });
// Per-route cap for the inbound webhook, tighter than the global one.
if (process.env.ROUTE_LIMIT) adapter.getInstance().addHook("onRoute", (r) => { if (r.url === "/webhooks/tracker") r.bodyLimit = Number(process.env.ROUTE_LIMIT); if (process.env.LOG_ROUTES) console.log("onRoute", r.method, r.url, r.bodyLimit); });
const app = await NestFactory.create<NestFastifyApplication>(AppModule, adapter, {
  rawBody: process.env.RAW !== "0", bodyParser: process.env.BODYPARSER !== "0", logger: ["error"],
});
app.useGlobalPipes(new StandardSchemaValidationPipe());

mkdirSync("out", { recursive: true });
if (process.env.EMIT) {
  if (decorator) writeFileSync("out/openapi.decorator.json", JSON.stringify(buildDocument(app, "scan"), null, 2));
  else {
    for (const [file, how] of [["nowebhooks", "none"], ["config", "config"], ["post", "post"]] as const)
      writeFileSync(`out/openapi.${file}.json`, JSON.stringify(buildDocument(app, how), null, 2));
  }
}
const doc = buildDocument(app, decorator ? "scan" : "config");
app.use("/reference", apiReference({ content: doc, withFastify: true }));
await app.listen(PORT, "127.0.0.1");
console.log(`ready ${PORT} RAW=${process.env.RAW ?? "-"} BODYPARSER=${process.env.BODYPARSER ?? "-"} AUTH_BODY=${process.env.AUTH_BODY ?? "-"} ROUTE_LIMIT=${process.env.ROUTE_LIMIT ?? "-"}`);
process.on("SIGTERM", async () => { await app.close(); process.exit(0); });
