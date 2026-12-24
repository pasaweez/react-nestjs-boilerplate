// DCR off: seed a pre-registered public client server-side, run code + PKCE over real HTTP, on the guarded client.
import { createServer } from "node:http";
import { createHash, randomBytes } from "node:crypto";
import { betterAuth } from "better-auth";
import { jwt } from "better-auth/plugins";
import { mcp, requireMcpAuth } from "@better-auth/mcp";
import { prismaAdapter } from "@better-auth/prisma-adapter";
import { createDb, stats } from "./db.ts";
import { fresh, rows, short } from "./lib.ts";

const PORT = 57941, BASE = `http://localhost:${PORT}`, RESOURCE = `${BASE}/mcp`, REDIRECT = "http://localhost:8090/callback";
const OPERATOR = "operator@example.test", PW = "password-1234";
const restrict = !!process.env.RESTRICT; // clientPrivileges: only the operator may manage clients
const file = fresh(`q2-${restrict ? "restrict" : "default"}`);
const db = createDb(file, { lock: true, txProp: "hidden" });
const make = (allowClients: boolean) => betterAuth({ baseURL: BASE, secret: "p4-secret-p4-secret-p4-secret-0123456789",
  database: prismaAdapter(db.client, { provider: "sqlite", transaction: false }),
  emailAndPassword: { enabled: true }, rateLimit: { enabled: false }, disabledPaths: ["/token"],
  plugins: [jwt({ disableSettingJwtHeader: true }), mcp({ loginPage: `${BASE}/sign-in`, consentPage: `${BASE}/consent`, resource: RESOURCE,
    allowDynamicClientRegistration: false, refreshTokenReuseInterval: 0,
    ...(restrict ? { clientPrivileges: () => allowClients } : {}) })] });
const auth = make(false); // the running API
const seedAuth = make(true); // only the seed script
let guard: any;
const server = createServer(async (req, res) => {
  const chunks: Buffer[] = []; for await (const c of req) chunks.push(c as Buffer);
  const r = new Request(BASE + req.url, { method: req.method, headers: req.headers as any, body: chunks.length ? Buffer.concat(chunks) : undefined });
  const out = new URL(r.url).pathname === "/mcp" ? await guard(r) : await auth.handler(r);
  const h: any = Object.fromEntries(out.headers); const sc = out.headers.getSetCookie(); if (sc.length) h["set-cookie"] = sc;
  res.writeHead(out.status, h); res.end(Buffer.from(await out.arrayBuffer()));
}).listen(PORT);
guard = requireMcpAuth(auth as any, () => Response.json({ ok: true }), { resource: RESOURCE });
await auth.$context;

const post = async (path: string, body: any, headers: any = {}, form = false) => {
  const r = await fetch(BASE + path, { method: "POST", redirect: "manual", headers: { "content-type": form ? "application/x-www-form-urlencoded" : "application/json", origin: BASE, ...headers }, body: form ? new URLSearchParams(body) : JSON.stringify(body) });
  const text = await r.text(); let json: any = null; try { json = JSON.parse(text); } catch {}
  return { status: r.status, json, text: text.slice(0, 200), cookie: r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; "), location: r.headers.get("location") };
};
const signUp = async (email: string) => (await post("/api/auth/sign-up/email", { email, password: PW, name: "A" })).cookie;
const operator = await signUp(OPERATOR), user = await signUp("user@example.test");
const clientBody = { client_name: "seeded-mcp", redirect_uris: [REDIRECT], token_endpoint_auth_method: "none" as const, application_type: "native" as const, grant_types: ["authorization_code" as const, "refresh_token" as const], response_types: ["code" as const] };
const log = (k: string, v: unknown) => console.log(k, JSON.stringify(v));

try { await auth.api.adminCreateOAuthClient({ body: clientBody }); log("adminCreate without headers", "OK"); } catch (e) { log("adminCreate without headers", short(e)); }
const overHttp = await post("/api/auth/admin/oauth2/create-client", clientBody, { cookie: operator });
log("HTTP /admin/oauth2/create-client (operator session)", overHttp.status);
const client: any = await seedAuth.api.adminCreateOAuthClient({ headers: new Headers({ cookie: operator }), body: clientBody });
log("adminCreate with operator headers", { client_id: !!client.client_id, client_secret: client.client_secret ?? null, auth_method: client.token_endpoint_auth_method, require_pkce: client.require_pkce ?? "(unset)" });
log("linked resources", rows(file, `select resourceId from oauthClientResource where clientId='${client.client_id}'`));

const meta: any = await (await fetch(`${BASE}/.well-known/oauth-authorization-server/api/auth`)).json();
log("metadata", { registration_endpoint: meta.registration_endpoint ?? null, dcr_supported: meta.dynamic_client_registration_supported ?? null });
for (const [who, cookie] of [["anonymous", ""], ["user session", user], ["operator session", operator]]) {
  const r = await post("/api/auth/oauth2/register", clientBody, cookie ? { cookie } : {});
  log(`POST /api/auth/oauth2/register ${who}`, { status: r.status, body: r.text });
}
const cc = await post("/api/auth/oauth2/create-client", clientBody, { cookie: user });
log("POST /api/auth/oauth2/create-client ordinary user", { status: cc.status, created: !!cc.json?.client_id });

async function flow(clientId: string, extra: Record<string, string> = {}, verifierOverride?: string) {
  const verifier = randomBytes(32).toString("base64url");
  const q = new URLSearchParams({ response_type: "code", client_id: clientId, redirect_uri: REDIRECT, scope: "openid offline_access", state: "s", code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256", resource: RESOURCE, ...extra });
  const a = await fetch(`${meta.authorization_endpoint}?${q}`, { redirect: "manual", headers: { cookie: user } });
  let loc = a.headers.get("location") ?? ((await a.json().catch(() => null)) as any)?.url;
  const toConsent = !!loc?.startsWith(`${BASE}/consent`);
  if (toConsent) { const c = await post("/api/auth/oauth2/consent", { accept: true, oauth_query: new URL(loc).search.slice(1) }, { cookie: user }); loc = c.json?.url ?? c.json?.redirect_uri ?? c.location; }
  const code = new URL(loc).searchParams.get("code");
  if (!code) return { authorizeStatus: a.status, error: loc.slice(0, 250) };
  const exchange = () => post("/api/auth/oauth2/token", { grant_type: "authorization_code", code, redirect_uri: REDIRECT, client_id: clientId, code_verifier: verifierOverride ?? verifier, resource: RESOURCE }, {}, true);
  const t = await exchange();
  return { authorizeStatus: a.status, toConsent, tokenStatus: t.status, token: t.json, exchange };
}
const f: any = await flow(client.client_id);
if (f.token?.access_token) {
  const claims = JSON.parse(Buffer.from(f.token.access_token.split(".")[1], "base64url").toString());
  const mcpCall = await post("/mcp", {}, { authorization: `Bearer ${f.token.access_token}` });
  const refresh = () => post("/api/auth/oauth2/token", { grant_type: "refresh_token", refresh_token: f.token.refresh_token, client_id: client.client_id, resource: RESOURCE }, {}, true);
  const rf = await refresh(), reuse = await refresh();
  const replay = await f.exchange();
  log("flow", { authorizeStatus: f.authorizeStatus, toConsent: f.toConsent, tokenStatus: f.tokenStatus, aud: claims.aud, hasRefresh: !!f.token.refresh_token, mcpCall: mcpCall.status, refresh: rf.status, refreshReuse: reuse.status, codeReplay: replay.status });
} else log("flow", { ...f, exchange: undefined });
const noPkce = await flow(client.client_id, {}, "x".repeat(43));
log("wrong code_verifier", { tokenStatus: (noPkce as any).tokenStatus ?? null, error: (noPkce as any).token?.error ?? (noPkce as any).error });
const np = await fetch(`${meta.authorization_endpoint}?${new URLSearchParams({ response_type: "code", client_id: client.client_id, redirect_uri: REDIRECT, scope: "openid", state: "s", resource: RESOURCE })}`, { redirect: "manual", headers: { cookie: user } });
log("authorize without code_challenge", { status: np.status, to: (np.headers.get("location") ?? (await np.text())).slice(0, 160) });
log("guard", { outerClientThrows: stats.guardThrows, clientPropsRead: [...stats.props].sort() });
server.close(); await db.close(); process.exit(0);
