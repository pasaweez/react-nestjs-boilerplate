// MCP server in its own process (ADR-0024, ADR-0031). Verifies tokens against api; serves its own Protected Resource Metadata (RFC 9728).
import http from "node:http";
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { createRemoteJWKSet, jwtVerify } from "jose";
import * as z from "zod";
const PORT = Number(process.env.PORT ?? 57613);
const SELF = process.env.MCP_ORIGIN ?? `http://localhost:${PORT}`;
const RESOURCE = `${SELF}/mcp`;
const API = process.env.API_URL ?? "http://localhost:57611";
const ISSUER = `${API}/api/auth`;
const TOKEN = process.env.INTERNAL_TOKEN ?? "dev-internal-token";
const jwks = createRemoteJWKSet(new URL(`${ISSUER}/jwks`));
const hops: number[] = [], jwtMs: number[] = [];
const internal = async (path: string, init: RequestInit = {}) => {
  const t = performance.now();
  const r = await fetch(API + path, { ...init, headers: { ...(init.headers ?? {}), "x-internal-token": TOKEN, "content-type": "application/json" } });
  const j = await r.json(); hops.push(performance.now() - t); return { status: r.status, body: j as any };
};
const handler = createMcpHandler((ctx?: any) => {
  const server = new McpServer({ name: "weather-mcp", version: "1.0.0" });
  server.registerTool("forecast", { description: "Forecast", inputSchema: z.object({ place: z.string() }) }, async ({ place }) => {
    const f = await internal("/internal/forecast"); return { content: [{ type: "text", text: `${place}: ${f.body.text}` }] };
  });
  return server;
}, { legacy: "reject" });
const challenge = () => ({ "www-authenticate": `Bearer resource_metadata="${SELF}/.well-known/oauth-protected-resource/mcp"`, "content-type": "application/json" });
async function authenticate(req: Request): Promise<{ ok: true; userId: string; via: string } | { ok: false }> {
  const authz = req.headers.get("authorization") ?? ""; const keyHdr = req.headers.get("x-api-key");
  const key = keyHdr ?? /^Bearer (zs_.+)$/.exec(authz)?.[1];
  if (key) { const v = await internal("/internal/api-keys/verify", { method: "POST", body: JSON.stringify({ key }) }); return v.body.valid ? { ok: true, userId: v.body.userId, via: "api-key" } : { ok: false }; }
  const m = /^Bearer (.+)$/.exec(authz); if (!m) return { ok: false };
  try { const t = performance.now(); const { payload } = await jwtVerify(m[1], jwks, { issuer: ISSUER, audience: RESOURCE, requiredClaims: ["exp", "sub"] }); jwtMs.push(performance.now() - t); return { ok: true, userId: String(payload.sub), via: "jwt" }; }
  catch { return { ok: false }; }
}
const server = http.createServer(async (nreq, nres) => {
  const url = new URL(nreq.url!, SELF);
  const send = (status: number, body: unknown, headers: Record<string, string> = { "content-type": "application/json" }) => { nres.writeHead(status, headers); nres.end(typeof body === "string" ? body : JSON.stringify(body)); };
  if (url.pathname.startsWith("/.well-known/oauth-protected-resource")) return send(200, { resource: RESOURCE, authorization_servers: [ISSUER], bearer_methods_supported: ["header"] });
  if (url.pathname === "/_stats") { const s = (a: number[]) => { const b = [...a].sort((x, y) => x - y); return { n: b.length, p50: b[Math.floor(b.length * 0.5)], p99: b[Math.floor(b.length * 0.99)] }; }; return send(200, { hop: s(hops), jwt: s(jwtMs) }); }
  if (url.pathname === "/_stats/reset") { hops.length = 0; jwtMs.length = 0; return send(200, {}); }
  if (url.pathname !== "/mcp") return send(404, { error: "not_found" });
  const chunks: Buffer[] = []; for await (const c of nreq) chunks.push(c as Buffer);
  const headers = new Headers(); for (const [k, v] of Object.entries(nreq.headers)) if (typeof v === "string") headers.set(k, v);
  const req = new Request(url, { method: nreq.method, headers, body: ["GET", "HEAD"].includes(nreq.method!) ? undefined : Buffer.concat(chunks) });
  const a = await authenticate(req);
  if (!a.ok) return send(401, { error: "invalid_token" }, challenge());
  const r = await handler.fetch(req); const out: Record<string, string> = {}; r.headers.forEach((v, k) => (out[k] = v));
  nres.writeHead(r.status, out); nres.end(Buffer.from(await r.arrayBuffer()));
});
server.listen(PORT, "127.0.0.1", () => console.log(`ready mcp ${PORT}`));
process.on("SIGTERM", () => { server.close(); process.exit(0); });
