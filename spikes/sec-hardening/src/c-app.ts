import "reflect-metadata";
import { All, Controller, Get, Inject, Module, Req, Res } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { FastifyAdapter } from "@nestjs/platform-fastify";
import { AllowAnonymous, AuthModule, Session, type UserSession } from "@thallesp/nestjs-better-auth";
import { requireMcpAuth } from "@better-auth/mcp";
import { createAuth, API_URL, MCP_RESOURCE } from "./c-auth.js";
import { PrismaClient } from "./generated/sqlite/client.js";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";

const prisma = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: process.env.SQLITE_URL ?? "file:./data/c.db" }) });
const auth = createAuth(prisma);
const clientIp = (req: any, _res: any, next: () => void) => { const raw = req.raw ?? req; raw.headers["x-client-ip"] = raw.socket?.remoteAddress ?? ""; next(); };
const toReq = (req: any) => { const raw = req.raw ?? req; const h = new Headers(); for (const [k, v] of Object.entries(raw.headers)) if (typeof v === "string") h.set(k, v); return new Request(new URL(API_URL).origin + raw.url, { method: req.method, headers: h }); };
const send = async (res: any, r: Response) => { res.code(r.status); r.headers.forEach((v, k) => res.header(k, v)); res.send(await r.text()); };

@Controller() class Routes {
  @Get("private/me") me(@Session() s: UserSession) { return { id: s.user.id }; }
  // stand-in MCP resource: same token check as the real one (requireMcpAuth verifies the JWT against JWKS), without the MCP SDK
  private guard = requireMcpAuth(auth as any, () => Response.json({ ok: true }), { resource: MCP_RESOURCE });
  @All("mcp") @AllowAnonymous() async mcp(@Req() req: any, @Res() res: any) { return send(res, await this.guard(toReq(req))); }
  @All(".well-known/oauth-authorization-server/api/auth") @AllowAnonymous() async asm(@Req() req: any, @Res() res: any) { return send(res, await auth.handler(toReq(req))); }
}
@Module({ imports: [AuthModule.forRoot({ auth: auth as any, middleware: clientIp })], controllers: [Routes] }) class AppModule {}
const app = await NestFactory.create(AppModule, new FastifyAdapter({ logger: false }), { bodyParser: false, logger: ["error", "warn"] });
await app.listen(Number(process.env.PORT ?? 57590), "127.0.0.1");
console.log("ready");
