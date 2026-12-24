// Core suite: node core.mjs <adapter> <db> <port>  -> results/core-<adapter>-<db>.json
import fs from "node:fs";
import { startServer, Client, recorder, assert, eq, sessionCookie, uniq, dbHandle, req, APP } from "./lib.mjs";
const [adapter = "fastify", db = "sqlite", port = "57002"] = process.argv.slice(2);
const { jwtVerify, createRemoteJWKSet, decodeProtectedHeader, SignJWT, importJWK } = req("jose");
const { io } = req("socket.io-client");
const { generate } = req("otplib");
const S = await startServer({ adapter, db, port: +port });
const DB = await dbHandle(S);
const { rows, run } = recorder();
const uid = async (e) => { const u = await DB.row("user", { email: e }); return u.id ?? u._id; };
const PW = "correct-horse-battery-1";
const ok = (r, m) => assert(r.status >= 200 && r.status < 300, `${m ?? "expected 2xx"} got ${r.status} ${r.text.slice(0, 200)}`);
const email = uniq("a"); const A = new Client(S.base);
let signupRes, signinCookieTokens = {};

await run("public route without auth -> 200", async () => { const r = await new Client(S.base).get("/public/weather"); eq(r.status, 200); return r.text; });
await run("private route without auth -> 401", async () => { const r = await new Client(S.base).get("/private/me"); eq(r.status, 401); return r.text; });
await run("sign-up email/password", async () => { signupRes = await A.post("/api/auth/sign-up/email", { name: "Ann", email, password: PW }); ok(signupRes); assert(sessionCookie(A), "no session cookie"); return { status: signupRes.status, user: signupRes.json?.user?.id }; });
await run("private route with session cookie -> 200", async () => { const r = await A.get("/private/me"); eq(r.status, 200); eq(r.json.email, email); return r.json; });
await run("cookie flags (Set-Cookie on sign-up, dev mode)", async () => signupRes.setCookie);
await run("argon2id hash actually stored", async () => { const user = await DB.row("user", { email }); const acc = await DB.row("account", { userId: user.id ?? user._id, providerId: "credential" }); assert(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/.test(acc.password), "row=" + acc.password.slice(0, 40)); return acc.password.slice(0, 45) + "..."; });
await run("sign-in wrong password -> 401", async () => { const r = await new Client(S.base).post("/api/auth/sign-in/email", { email, password: "wrong-password-1" }); eq(r.status, 401); return r.text; });
let B;
await run("sign-in right password, new session token differs from sign-up token (fixation)", async () => {
  B = new Client(S.base); const before = sessionCookie(A)[1];
  // fixation attempt: send the OLD cookie while signing in; server must issue a different token
  const r = await B.post("/api/auth/sign-in/email", { email, password: PW }, { headers: { cookie: A.cookieHeader() } }); ok(r);
  const after = sessionCookie(B)[1]; assert(after && after !== before, "token unchanged"); const rows2 = await DB.row("session", { token: after.split(".")[0] }); assert(rows2, "session row missing for new token");
  return { oldPrefix: before.slice(0, 8), newPrefix: after.slice(0, 8), bearerHeader: !!r.headers.get("set-auth-token") };
});
await run("untrusted origin rejected (POST sign-in, Origin evil.test)", async () => { const r = await new Client(S.base).post("/api/auth/sign-in/email", { email, password: PW }, { origin: "http://evil.test" }); assert(r.status === 403, `status ${r.status} ${r.text.slice(0, 120)}`); return { status: r.status, body: r.text }; });
await run("untrusted origin rejected WITH session cookie (POST sign-out)", async () => { const r = await B.post("/api/auth/sign-out", {}, { origin: "http://evil.test" }); eq(r.status, 403); const still = await B.get("/private/me"); eq(still.status, 200, "session must survive"); return { status: r.status, body: r.text }; });
await run("request with no Origin header + cookie (non-browser)", async () => { const r = await B.post("/api/auth/get-session", {}, { origin: null }); return { status: r.status }; });
await run("CORS preflight from trusted origin: single ACAO header, credentials", async () => { const r = await fetch(S.base + "/api/auth/sign-in/email", { method: "OPTIONS", headers: { origin: "http://localhost:57020", "access-control-request-method": "POST", "access-control-request-headers": "content-type" } }); const acao = r.headers.get("access-control-allow-origin"); assert(!acao.includes(","), "duplicate ACAO: " + acao); eq(r.headers.get("access-control-allow-credentials"), "true"); return { status: r.status, acao, acac: r.headers.get("access-control-allow-credentials"), acam: r.headers.get("access-control-allow-methods") }; });
await run("CORS preflight from evil origin: evil origin not echoed", async () => { const r = await fetch(S.base + "/api/auth/sign-in/email", { method: "OPTIONS", headers: { origin: "http://evil.test", "access-control-request-method": "POST" } }); assert(r.headers.get("access-control-allow-origin") !== "http://evil.test", "evil origin allowed"); return { status: r.status, acao: r.headers.get("access-control-allow-origin") }; });
await run("CORS preflight on app route /private/me from trusted origin", async () => { const r = await fetch(S.base + "/private/me", { method: "OPTIONS", headers: { origin: "http://localhost:57020", "access-control-request-method": "GET" } }); return { status: r.status, acao: r.headers.get("access-control-allow-origin") }; });
await run("session revocation: revoke-session from 2nd session kills 1st immediately", async () => {
  const C = new Client(S.base), D = new Client(S.base); ok(await C.post("/api/auth/sign-in/email", { email, password: PW })); ok(await D.post("/api/auth/sign-in/email", { email, password: PW }));
  eq((await C.get("/private/me")).status, 200); const tokC = sessionCookie(C)[1]; const raw = decodeURIComponent(tokC).split(".")[0];
  const rv = await D.post("/api/auth/revoke-session", { token: raw }); ok(rv, "revoke");
  const replay = await new Client(S.base).get("/private/me", { headers: { cookie: C.cookieHeader() } }); eq(replay.status, 401, "replay of revoked cookie"); return { replayStatus: replay.status };
});
await run("sign-out kills session immediately (replay saved cookie -> 401)", async () => {
  const C = new Client(S.base); ok(await C.post("/api/auth/sign-in/email", { email, password: PW })); const saved = C.cookieHeader();
  const so = await C.post("/api/auth/sign-out", {}); ok(so); const replay = await new Client(S.base).get("/private/me", { headers: { cookie: saved } }); eq(replay.status, 401); return { signOut: so.status, replay: replay.status, clearedCookies: so.setCookie.map((c) => c.split(";").slice(0, 3).join(";")) };
});
await run("session expiry: expiresAt in the past -> 401", async () => {
  const C = new Client(S.base); ok(await C.post("/api/auth/sign-in/email", { email, password: PW })); eq((await C.get("/private/me")).status, 200);
  const tok = decodeURIComponent(sessionCookie(C)[1]).split(".")[0]; await DB.expire(tok); const r = await C.get("/private/me"); eq(r.status, 401); return { after: r.status };
});
await run("bearer plugin: set-auth-token header works as Authorization Bearer, no cookie", async () => {
  const C = new Client(S.base); const r = await C.post("/api/auth/sign-in/email", { email, password: PW }); const t = r.headers.get("set-auth-token"); assert(t, "no set-auth-token");
  const N = new Client(S.base); N.bearer = t; const me = await N.get("/private/me"); eq(me.status, 200); return { tokenLen: t.length };
});
let jwt, jwks;
await run("JWT plugin: /api/auth/token returns JWT; JWKS endpoint", async () => {
  const C = new Client(S.base); ok(await C.post("/api/auth/sign-in/email", { email, password: PW })); const t = await C.get("/api/auth/token"); ok(t, "token"); jwt = t.json.token; const j = await C.get("/api/auth/jwks"); ok(j); jwks = j.json;
  return { header: decodeProtectedHeader(jwt), jwksKeys: jwks.keys.map((k) => ({ kty: k.kty, crv: k.crv, alg: k.alg, kid: k.kid })), claims: JSON.parse(Buffer.from(jwt.split(".")[1], "base64url")) };
});
await run("second service verifies JWT with jose via JWKS URL (no DB)", async () => {
  const JWKS = createRemoteJWKSet(new URL(S.base + "/api/auth/jwks")); const { payload } = await jwtVerify(jwt, JWKS, { issuer: S.base, audience: S.base, requiredClaims: ["exp", "sub"] }); return { sub: payload.sub, expIn: payload.exp - Math.floor(Date.now() / 1000) };
});
await run("JWT tampered payload rejected; wrong audience rejected; expired rejected (currentDate +16 min)", async () => {
  const JWKS = createRemoteJWKSet(new URL(S.base + "/api/auth/jwks")); const [h, p, s] = jwt.split("."); const pl = JSON.parse(Buffer.from(p, "base64url")); pl.sub = "attacker";
  const out = {}; const t = async (n, f) => { try { await f(); out[n] = "ACCEPTED"; } catch (e) { out[n] = e.code ?? e.message; } };
  await t("tampered", () => jwtVerify(`${h}.${Buffer.from(JSON.stringify(pl)).toString("base64url")}.${s}`, JWKS, { issuer: S.base, audience: S.base }));
  await t("wrongAud", () => jwtVerify(jwt, JWKS, { issuer: S.base, audience: "other" }));
  await t("wrongIss", () => jwtVerify(jwt, JWKS, { issuer: "http://evil.test", audience: S.base }));
  await t("expired", () => jwtVerify(jwt, JWKS, { issuer: S.base, audience: S.base, currentDate: new Date(Date.now() + 16 * 60 * 1000) }));
  await t("algNone", () => jwtVerify(`${Buffer.from('{"alg":"none"}').toString("base64url")}.${p}.`, JWKS, { issuer: S.base, audience: S.base }));
  assert(Object.values(out).every((v) => v !== "ACCEPTED"), JSON.stringify(out)); return out;
});
await run("JWT stays valid after sign-out (stateless limit)", async () => {
  const C = new Client(S.base); ok(await C.post("/api/auth/sign-in/email", { email, password: PW })); const t = (await C.get("/api/auth/token")).json.token; await C.post("/api/auth/sign-out", {});
  const JWKS = createRemoteJWKSet(new URL(S.base + "/api/auth/jwks")); const { payload } = await jwtVerify(t, JWKS, { issuer: S.base, audience: S.base }); return { acceptedAfterSignOut: true, sub: payload.sub };
});
// ---- Socket.IO handshake
const sock = (opts) => new Promise((res) => { const s = io(S.base, { transports: ["websocket"], reconnection: false, timeout: 4000, ...opts }); s.on("connect", () => { s.emit("ping", {}, (a) => { s.close(); res({ connected: true, ack: a }); }); }); s.on("connect_error", (e) => { s.close(); res({ connected: false, error: e.message }); }); });
await run("Socket.IO: cookie handshake accepted", async () => { const C = new Client(S.base); ok(await C.post("/api/auth/sign-in/email", { email, password: PW })); const r = await sock({ extraHeaders: { cookie: C.cookieHeader(), origin: "http://localhost:57020" } }); assert(r.connected, JSON.stringify(r)); return r; });
await run("Socket.IO: bearer token in auth.token accepted", async () => { const C = new Client(S.base); const l = await C.post("/api/auth/sign-in/email", { email, password: PW }); const r = await sock({ auth: { token: l.headers.get("set-auth-token") } }); assert(r.connected, JSON.stringify(r)); return r; });
await run("Socket.IO: no credentials rejected", async () => { const r = await sock({}); assert(!r.connected && r.error === "unauthorized", JSON.stringify(r)); return r; });
await run("Socket.IO: garbage token rejected", async () => { const r = await sock({ auth: { token: "garbage" } }); assert(!r.connected, JSON.stringify(r)); return r; });
await run("Socket.IO: signed-out cookie rejected", async () => { const C = new Client(S.base); ok(await C.post("/api/auth/sign-in/email", { email, password: PW })); const saved = C.cookieHeader(); await C.post("/api/auth/sign-out", {}); const r = await sock({ extraHeaders: { cookie: saved } }); assert(!r.connected, JSON.stringify(r)); return r; });
await run("Socket.IO: expired session rejected", async () => { const C = new Client(S.base); ok(await C.post("/api/auth/sign-in/email", { email, password: PW })); const tok = decodeURIComponent(sessionCookie(C)[1]).split(".")[0]; await DB.expire(tok); const r = await sock({ extraHeaders: { cookie: C.cookieHeader() } }); assert(!r.connected, JSON.stringify(r)); return r; });
// ---- 2FA
const tfEmail = uniq("tf"); const T = new Client(S.base); let secret, backup;
await run("2FA: enable returns totpURI + backup codes; not active until TOTP verified", async () => {
  ok(await T.post("/api/auth/sign-up/email", { name: "Tee", email: tfEmail, password: PW })); const e = await T.post("/api/auth/two-factor/enable", { password: PW }); ok(e, "enable");
  secret = new URL(e.json.totpURI).searchParams.get("secret"); backup = e.json.backupCodes; const u = await DB.row("user", { email: tfEmail });
  return { totpURI: e.json.totpURI.replace(secret, "<secret>"), backupCodes: backup.length, twoFactorEnabledBeforeVerify: !!u.twoFactorEnabled };
});
await run("2FA: verify-totp with generated code activates", async () => { const code = await generate({ secret }); const v = await T.post("/api/auth/two-factor/verify-totp", { code }); ok(v); const u = await DB.row("user", { email: tfEmail }); assert(u.twoFactorEnabled, "flag not set"); return { status: v.status, twoFactorEnabled: !!u.twoFactorEnabled }; });
await run("2FA: sign-in now needs second factor (no session until verified)", async () => { const C = new Client(S.base); const r = await C.post("/api/auth/sign-in/email", { email: tfEmail, password: PW }); ok(r); assert(r.json.twoFactorRedirect === true, JSON.stringify(r.json)); const me = await C.get("/private/me"); eq(me.status, 401, "private route before 2nd factor"); return { body: r.json, privateBefore: me.status }; });
await run("2FA: wrong TOTP code rejected", async () => { const C = new Client(S.base); await C.post("/api/auth/sign-in/email", { email: tfEmail, password: PW }); const r = await C.post("/api/auth/two-factor/verify-totp", { code: "000000" }); assert(r.status >= 400, "status " + r.status); const me = await C.get("/private/me"); eq(me.status, 401); return { status: r.status, body: r.text }; });
await run("2FA: right TOTP code completes sign-in", async () => { const C = new Client(S.base); await C.post("/api/auth/sign-in/email", { email: tfEmail, password: PW }); const code = await generate({ secret }); const r = await C.post("/api/auth/two-factor/verify-totp", { code }); ok(r); eq((await C.get("/private/me")).status, 200); return { status: r.status }; });
await run("2FA: backup code works once, reuse rejected", async () => {
  const code = backup[0]; const C = new Client(S.base); await C.post("/api/auth/sign-in/email", { email: tfEmail, password: PW }); const r1 = await C.post("/api/auth/two-factor/verify-backup-code", { code }); ok(r1, "first use"); eq((await C.get("/private/me")).status, 200);
  const D = new Client(S.base); await D.post("/api/auth/sign-in/email", { email: tfEmail, password: PW }); const r2 = await D.post("/api/auth/two-factor/verify-backup-code", { code }); assert(r2.status >= 400, "reuse accepted " + r2.status); eq((await D.get("/private/me")).status, 401);
  const tf = await DB.row("twoFactor", { userId: await uid(tfEmail) }); return { first: r1.status, reuse: r2.status, reuseBody: r2.text, secretStoredAs: String(tf.secret).slice(0, 12) + "...", backupStoredAs: String(tf.backupCodes).slice(0, 12) + "..." };
});
await run("2FA: TOTP code replay inside the same 30 s window", async () => { const code = await generate({ secret }); const a = new Client(S.base), b = new Client(S.base); for (const c of [a, b]) await c.post("/api/auth/sign-in/email", { email: tfEmail, password: PW }); const r1 = await a.post("/api/auth/two-factor/verify-totp", { code }); const r2 = await b.post("/api/auth/two-factor/verify-totp", { code }); return { first: r1.status, replaySameCode: r2.status, note: "200 on replay means no one-time-use tracking of TOTP" }; });
// ---- DB footprint
await run("DB tables/collections created", async () => { if (DB.kind === "sqlite") return DB.raw.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma%'").all().map((x) => x.name); return (await DB.raw.listCollections().toArray()).map((c) => c.name); });
await run("session row shape", async () => { const u = await DB.row("user", { email }); const s = await DB.row("session", { userId: u.id ?? u._id }); return Object.keys(s); });
const log = S.log(); const errs = log.split("\n").filter((l) => /ERROR|WARN|Error/.test(l)).slice(0, 10);
await DB.close(); await S.stop();
const out = { adapter, db, port, date: new Date().toISOString(), node: process.version, rows, serverLogErrors: errs };
fs.writeFileSync(new URL(`../results/core-${adapter}-${db}.json`, import.meta.url), JSON.stringify(out, null, 1));
console.log(`\n${adapter}/${db}: ${rows.filter((r) => r.pass).length}/${rows.length} passed; log errors: ${errs.length}`);
