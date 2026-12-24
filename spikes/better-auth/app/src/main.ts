import "reflect-metadata";
import { Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { ExpressAdapter } from "@nestjs/platform-express";
import { AuthModule } from "@thallesp/nestjs-better-auth";
import { createAuth, SPA_ORIGIN } from "./auth.js";
import { createPrisma } from "./prisma.js";
import { RoutesController, JoseController } from "./routes.controller.js";
import { McpController } from "./mcp.controller.js";
import { EventsGateway, AUTH } from "./events.gateway.js";

const ADAPTER = process.env.ADAPTER ?? "fastify", DB = (process.env.DB ?? "sqlite") as "sqlite" | "mongodb";
// Direct connection (no proxy): our code sets the header Better Auth is told to trust (rate-limit docs, "Clients connect directly").
const clientIp = (req: any, _res: any, next: () => void) => { const raw = req.raw ?? req; raw.headers["x-client-ip"] = raw.socket?.remoteAddress ?? ""; next(); };
const JOSE_ONLY = process.env.MODE === "jose"; // baseline app: same Nest+Fastify, no Better Auth at all
let AppModule: any;
if (JOSE_ONLY) {
  @Module({ controllers: [JoseController] }) class JoseApp {}
  AppModule = JoseApp;
} else {
  const prisma = await createPrisma(DB);
  const auth = createAuth(prisma, DB);
  @Module({ imports: [AuthModule.forRoot({ auth, middleware: clientIp })], controllers: [RoutesController, JoseController, ...(process.env.BA_MCP === "1" ? [McpController] : [])], providers: [EventsGateway, { provide: AUTH, useValue: auth }] })
  class BaApp {}
  AppModule = BaApp;
}

const app = await NestFactory.create(AppModule, ADAPTER === "fastify" ? new FastifyAdapter({ logger: false }) : new ExpressAdapter(), { bodyParser: false, logger: process.env.NEST_LOG ? ["error", "warn", "log"] : false });
app.enableCors({ origin: SPA_ORIGIN, credentials: true });
await app.listen(Number(process.env.PORT ?? 57002), "127.0.0.1");
console.log(`ready ${ADAPTER} ${DB} ${process.env.PORT ?? 57002}`);
