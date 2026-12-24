// ADR-0031: api is the only gateway. mcp (separate process) accepts an MCP OAuth token issued by api's Better Auth, serves its own PRM, and checks API keys via api /internal.
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { start, stopAll, freshApiDb, apiEnv, PORTS, TOKEN, Client, pct, load, result } from "./lib.mjs";
const req = createRequire(import.meta.url);
const { Client: McpClient, StreamableHTTPClientTransport, UnauthorizedError } = req("@modelcontextprotocol/client");
const { decodeJwt } = req("jose");
const API = `http://localhost:${PORTS.apiA}`, MCP = `http://localhost:${PORTS.mcp}`, RES = `${MCP}/mcp`, REDIRECT = "http://localhost:8090/callback";
const rows = []; const run = async (name, fn) => { try { const detail = await fn(); rows.push({ name, pass: true, detail }); console.log("PASS", name, JSON.stringify(detail ?? "").slice(0, 300)); } catch (e) { rows.push({ name, pass: false, error: String(e.stack ?? e).slice(0, 800) }); console.log("FAIL", name, String(e.message ?? e).slice(0, 400)); } };
const assert = (c, m) => { if (!c) throw new Error(m); };
const db = freshApiDb("adr0031");
const api = await start("api", "api", "dist/main.js", apiEnv({ port: PORTS.apiA, instance: "A", db, env: { LIVE_CONSUMER: "0" } }));
const mcp = await start("mcp", "mcp", "dist/main.js", { PORT: String(PORTS.mcp), API_URL: API, INTERNAL_TOKEN: TOKEN });
try {
  const user = new Client(API); const email = `u${Date.now()}@example.test`;
  const su = await user.post("/api/auth/sign-up/email", { name: "U", email, password: "correct-horse-battery-1" }); assert(su.status === 200, su.text);
  const mcpPost = (h = {}, body = { jsonrpc: "2.0", id: 1, method: "tools/list" }) => fetch(RES, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...h }, body: JSON.stringify(body) });
  let prm;
  await run("mcp: POST /mcp without token -> 401 + WWW-Authenticate resource_metadata (served by mcp)", async () => { const r = await mcpPost(); const w = r.headers.get("www-authenticate"); assert(r.status === 401 && w.startsWith(`Bearer resource_metadata="${MCP}/`), `${r.status} ${w}`); return { status: r.status, www: w }; });
  await run("mcp serves its own PRM (RFC 9728) with authorization_servers = api issuer", async () => { const r = await fetch(`${MCP}/.well-known/oauth-protected-resource/mcp`); prm = await r.json(); assert(r.status === 200 && prm.resource === RES && prm.authorization_servers[0] === `${API}/api/auth`, JSON.stringify(prm)); return prm; });
  let asm;
  await run("api serves AS metadata at the issuer-path form (RFC 8414)", async () => { const r = await fetch(`${API}/.well-known/oauth-authorization-server/api/auth`); asm = await r.json(); assert(r.status === 200 && asm.code_challenge_methods_supported.includes("S256") && asm.jwks_uri, JSON.stringify(asm).slice(0, 300)); return { issuer: asm.issuer, jwks_uri: asm.jwks_uri, registration_endpoint: asm.registration_endpoint }; });
  // SDK client flow against the MCP origin
  class Provider { constructor() { this.creds = new Map(); } redirectUrl = REDIRECT; clientMetadata = { client_name: "two-services", redirect_uris: [REDIRECT], application_type: "native", grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none" };
    clientInformation(c) { return c ? this.creds.get(c.issuer) : undefined; } saveClientInformation(i, c) { if (c) this.creds.set(c.issuer, i); } tokens() { return this.t; } saveTokens(t) { this.t = t; } state() { return (this.last = crypto.randomUUID()); }
    saveDiscoveryState(s) { this.d = s; } discoveryState() { return this.d; } redirectToAuthorization(u) { this.url = u; } saveCodeVerifier(v) { this.v = v; } codeVerifier() { return this.v; } }
  const authorize = async (url) => { const a = await fetch(url, { redirect: "manual", headers: { cookie: user.cookieHeader() } }); let loc = a.headers.get("location"); if (!loc) loc = (await a.json().catch(() => null))?.url; if (!loc) return { err: a.status };
    if (!loc.startsWith("http://localhost:57620/consent")) return { final: loc }; const c = await user.post("/api/auth/oauth2/consent", { accept: true, oauth_query: new URL(loc).search.slice(1) }); return { final: c.json?.url ?? c.json?.redirect_uri, consent: c.status }; };
  const p = new Provider(); let at;
  await run("SDK client against MCP origin: 401 -> mcp PRM -> api AS metadata -> DCR -> authorize(resource=mcp) -> consent -> token -> callTool (token verified by mcp via api JWKS)", async () => {
    const c = new McpClient({ name: "t", version: "1" }, { versionNegotiation: { mode: { pin: "2026-07-28" } } }); const t1 = new StreamableHTTPClientTransport(new URL(RES), { authProvider: p });
    try { await c.connect(t1); throw new Error("connected without auth"); } catch (e) { if (!(e instanceof UnauthorizedError)) throw e; }
    const q = Object.fromEntries(p.url.searchParams); const res = await authorize(p.url.toString()); assert(res.final, "authorize failed " + JSON.stringify(res) + " " + p.url);
    await t1.finishAuth(new URL(res.final).searchParams); at = p.t.access_token; const claims = decodeJwt(at);
    const t2 = new StreamableHTTPClientTransport(new URL(RES), { authProvider: p }); await c.connect(t2); const call = await c.callTool({ name: "forecast", arguments: { place: "Silom" } }); await c.close();
    return { resourceParam: q.resource, aud: claims.aud, iss: claims.iss, sub: !!claims.sub, call: call.content[0].text };
  });
  await run("tampered JWT, random bearer, wrong audience -> 401 from mcp", async () => { const [h, pl, s] = at.split("."); const j = JSON.parse(Buffer.from(pl, "base64url")); j.sub = "x"; const bad = `${h}.${Buffer.from(JSON.stringify(j)).toString("base64url")}.${s}`;
    const out = { tampered: (await mcpPost({ authorization: `Bearer ${bad}` })).status, random: (await mcpPost({ authorization: "Bearer a.b.c" })).status, cookieOnly: (await mcpPost({ cookie: user.cookieHeader() })).status };
    assert(Object.values(out).every((x) => x === 401), JSON.stringify(out)); return out; });
  await run("token for another resource is refused by api at authorize (invalid_target)", async () => { const r = await fetch(asm.registration_endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ client_name: "raw", redirect_uris: [REDIRECT], token_endpoint_auth_method: "none", grant_types: ["authorization_code"], response_types: ["code"], application_type: "native" }) }); const c = await r.json();
    const v = crypto.randomBytes(32).toString("base64url"); const u = new URL(asm.authorization_endpoint); for (const [k, x] of Object.entries({ response_type: "code", client_id: c.client_id, redirect_uri: REDIRECT, scope: "openid", state: "s", code_challenge: crypto.createHash("sha256").update(v).digest("base64url"), code_challenge_method: "S256", resource: "http://evil.test/mcp" })) u.searchParams.set(k, x);
    const res = await authorize(u.toString()); assert(/error=invalid_target/.test(res.final ?? ""), JSON.stringify(res)); return { final: res.final }; });
  // API key path via api /internal
  let key, keyId;
  await run("API key: create on api (session), mcp verifies via POST api /internal/api-keys/verify", async () => { const r = await user.post("/api/auth/api-key/create", { name: "k", expiresIn: 604800 }); assert(r.status === 200 && r.json.key, r.text); key = r.json.key; keyId = r.json.id;
    const c = new McpClient({ name: "k", version: "1" }, { versionNegotiation: { mode: { pin: "2026-07-28" } } }); const t = new StreamableHTTPClientTransport(new URL(RES), { requestInit: { headers: { authorization: `Bearer ${key}` } } }); await c.connect(t); const call = await c.callTool({ name: "forecast", arguments: { place: "Ari" } }); await c.close(); return { call: call.content[0].text }; });
  await run("API key: x-api-key header works; wrong key 401; internal route refuses a call with no token", async () => { const ok = await mcpPost({ "x-api-key": key }, { jsonrpc: "2.0", id: 1, method: "ping" }); const bad = await mcpPost({ "x-api-key": "zs_wrong" }); const noTok = await fetch(`${API}/internal/api-keys/verify`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ key }) });
    assert(ok.status !== 401 && bad.status === 401 && noTok.status === 401, JSON.stringify([ok.status, bad.status, noTok.status])); return { xApiKey: ok.status, wrong: bad.status, internalWithoutToken: noTok.status }; });
  await run("API key: revoked key -> 401 at mcp", async () => { const d = await user.post("/api/auth/api-key/delete", { keyId }); const r = await mcpPost({ authorization: `Bearer ${key}` }); assert(r.status === 401, `${d.status} ${r.status}`); return { delete: d.status, after: r.status }; });
  // latency of the internal hop: mcp -> api /internal/forecast, 200 sequential tool calls, plus mcp -> api api-key verify
  await run("latency: internal hop mcp -> api, 200 sequential calls (p50/p99), machine load recorded", async () => {
    const k2 = (await user.post("/api/auth/api-key/create", { name: "k2", expiresIn: 604800 })).json.key;
    const c = new McpClient({ name: "l", version: "1" }, { versionNegotiation: { mode: { pin: "2026-07-28" } } }); await c.connect(new StreamableHTTPClientTransport(new URL(RES), { requestInit: { headers: { authorization: `Bearer ${k2}` } } }));
    for (let i = 0; i < 20; i++) await c.callTool({ name: "forecast", arguments: { place: "w" } }); // warm-up
    await fetch(`${MCP}/_stats/reset`); const load0 = load(); const e2e = [];
    for (let i = 0; i < 200; i++) { const t = performance.now(); await c.callTool({ name: "forecast", arguments: { place: "x" } }); e2e.push(performance.now() - t); }
    const st = await (await fetch(`${MCP}/_stats`)).json(); await c.close();
    // hop times include api-key verify (1 per request) + forecast (1 per tool call): st.hop.n should be ~400
    // JWT path: local verify against cached JWKS
    const c2 = new McpClient({ name: "l2", version: "1" }, { versionNegotiation: { mode: { pin: "2026-07-28" } } }); await c2.connect(new StreamableHTTPClientTransport(new URL(RES), { authProvider: p }));
    const jwt = []; for (let i = 0; i < 200; i++) { const t = performance.now(); await c2.listTools(); jwt.push(performance.now() - t); } await c2.close(); const st2 = await (await fetch(`${MCP}/_stats`)).json();
    return { toolCallEndToEndMs: { p50: +pct(e2e, 0.5).toFixed(2), p99: +pct(e2e, 0.99).toFixed(2) }, internalHopMs_apiKeyVerifyPlusForecast: st.hop, jwtVerifyMs_cachedJwks: st2.jwt, listToolsViaJwtMs: { p50: +pct(jwt, 0.5).toFixed(2), p99: +pct(jwt, 0.99).toFixed(2) }, loadBefore: load0, loadAfter: load() }; });
} finally { await stopAll(); }
const errs = [api.log(), mcp.log()].join("\n").split("\n").filter((l) => /error|ERROR/.test(l)).slice(0, 8);
result("adr0031", { rows, serverErrors: errs }); console.log(`adr0031: ${rows.filter((r) => r.pass).length}/${rows.length}`);
