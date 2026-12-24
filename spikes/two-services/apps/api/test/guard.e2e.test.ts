import "reflect-metadata";
import { Test } from "@nestjs/testing";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { writeFileSync } from "node:fs";
process.env.DATABASE_URL = `file:${process.env.TMPDIR ?? "/tmp"}/ts-guard-test.db`;
const { AppModule } = await import("../src/app.module.js");
const { AUTH, GUARD_STATS } = await import("../src/common/session.guard.js");
const { config } = await import("../src/config.js");
let app: NestFastifyApplication; const routes: { method: string; url: string }[] = [];
const sessions: Record<string, string> = { "good-cookie": "user-1" };
const fakeAuth = { api: { getSession: async ({ headers }: any) => { const u = sessions[headers.get("cookie") ?? ""]; return u ? { user: { id: u } } : null; } }, handler: async () => new Response("{}", { status: 200 }) };
beforeAll(async () => {
  const mod = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(AUTH).useValue(fakeAuth).compile();
  app = mod.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
  app.getHttpAdapter().getInstance().addHook("onRoute", (r: any) => { for (const m of [r.method].flat()) if (m !== "HEAD" && m !== "OPTIONS") routes.push({ method: m, url: r.url }); });
  await app.init(); await app.getHttpAdapter().getInstance().ready();
});
afterAll(async () => { await app.close(); });
const concrete = (u: string) => u.replace(/:\w+/g, "x").replace("*", "x");
const call = (r: { method: string; url: string }, headers: Record<string, string> = {}) => app.inject({ method: r.method as any, url: concrete(r.url), headers });
describe("ADR-0030 default deny", () => {
  it("every route from the live router: classify by anonymous request, compare to the intended public list", async () => {
    const out: any[] = [];
    for (const r of routes) { GUARD_STATS.getSession = 0; const res = await call(r); out.push({ ...r, anon: res.statusCode, sessionLookups: GUARD_STATS.getSession }); }
    writeFileSync(new URL("../../../results/adr0030-routes.json", import.meta.url), JSON.stringify(out, null, 1));
    const isIntendedPublic = (u: string) => u.startsWith("/v1/public/") || u.startsWith("/api/auth/") || u.startsWith("/.well-known/");
    const accidentallyPublic = out.filter((o) => o.anon !== 401 && !isIntendedPublic(o.url));
    const intendedButDenied = out.filter((o) => o.anon === 401 && isIntendedPublic(o.url));
    expect(accidentallyPublic).toEqual([]); expect(intendedButDenied).toEqual([]);
    const privateRoutes = out.filter((o) => o.url.startsWith("/v1/") && !o.url.startsWith("/v1/public/"));
    expect(privateRoutes.length).toBeGreaterThanOrEqual(5);
    expect(privateRoutes.every((o) => o.anon === 401)).toBe(true);
    // public routes pay no session lookup (ADR-0030 Confirmation)
    expect(out.filter((o) => isIntendedPublic(o.url)).every((o) => o.sessionLookups === 0)).toBe(true);
    console.log("ROUTES", JSON.stringify(out.map((o) => `${o.method} ${o.url} -> ${o.anon} lookups=${o.sessionLookups}`)));
  });
  it("private route: 401 without session, 200 with session", async () => {
    expect((await call({ method: "GET", url: "/v1/me" })).statusCode).toBe(401);
    expect((await call({ method: "GET", url: "/v1/me" }, { cookie: "bad" })).statusCode).toBe(401);
    expect((await call({ method: "GET", url: "/v1/me" }, { cookie: "good-cookie" })).statusCode).toBe(200);
  });
  it("/internal/*: no token, wrong token, session cookie only -> 401; correct token -> 200", async () => {
    const r = { method: "GET", url: "/internal/ping" };
    const got = { none: (await call(r)).statusCode, wrong: (await call(r, { "x-internal-token": "nope" })).statusCode, cookieOnly: (await call(r, { cookie: "good-cookie" })).statusCode, ok: (await call(r, { "x-internal-token": config.internalToken })).statusCode };
    console.log("INTERNAL", JSON.stringify(got));
    expect(got).toEqual({ none: 401, wrong: 401, cookieOnly: 401, ok: 200 });
  });
  it("a path trick cannot reach /internal without the token (case, double slash, query)", async () => {
    const r = ["/internal/ping?x=1", "//internal/ping", "/INTERNAL/ping", "/internal/../internal/ping"];
    const codes: Record<string, number> = {}; for (const u of r) codes[u] = (await app.inject({ method: "GET", url: u })).statusCode;
    console.log("PATHTRICKS", JSON.stringify(codes)); expect(Object.values(codes).every((c) => c === 401 || c === 404)).toBe(true);
  });
});
