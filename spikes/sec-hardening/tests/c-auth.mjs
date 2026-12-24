// C. Better Auth hardening. Run: node tests/c-auth.mjs [cache|reuse|ttl|dcr|totp ...]   (needs `npm run build`; port 57590)
import crypto from "node:crypto";
import { writeFileSync, existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { startC, Client, uniq, PW, sleep, ROOT } from "./lib.mjs";
const require = createRequire(ROOT + "/package.json");
const { generate } = require("otplib"); const { decodeJwt } = require("jose");
const only = process.argv.slice(2); const want = (n) => !only.length || only.includes(n);
const results = existsSync(ROOT + "/results/c-auth.json") ? JSON.parse(readFileSync(ROOT + "/results/c-auth.json", "utf8")) : {};
const b64u = (b) => Buffer.from(b).toString("base64url"); const REDIRECT = "http://localhost:8090/callback";
const log = (k, v) => { console.log(k, JSON.stringify(v)); };

async function signedUp(S) { const c = new Client(S.base); const email = uniq("c"); const r = await c.post("/api/auth/sign-up/email", { name: "C", email, password: PW }); if (r.status !== 200) throw new Error("sign-up " + r.status + r.text); return { c, email }; }
const asmOf = async (S) => (await fetch(`${S.base}/.well-known/oauth-authorization-server/api/auth`)).json();
const register = (asm, jar) => fetch(asm.registration_endpoint, { method: "POST", headers: { "content-type": "application/json", ...(jar ? { cookie: jar.cookieHeader(), origin: jar.origin } : {}) }, body: JSON.stringify({ client_name: "raw", redirect_uris: [REDIRECT], token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], application_type: "native" }) }).then(async (r) => ({ status: r.status, json: await r.json().catch(() => null) }));
async function getTokens(S, user, scope = "openid offline_access") {
  const asm = await asmOf(S); const reg = await register(asm); if (reg.status >= 300) throw new Error("register " + JSON.stringify(reg));
  const verifier = b64u(crypto.randomBytes(32)); const u = new URL(asm.authorization_endpoint);
  for (const [k, v] of Object.entries({ response_type: "code", client_id: reg.json.client_id, redirect_uri: REDIRECT, scope, state: "s", code_challenge: b64u(crypto.createHash("sha256").update(verifier).digest()), code_challenge_method: "S256", resource: `${S.base}/mcp`, prompt: "consent" })) u.searchParams.set(k, v);
  const a = await fetch(u, { redirect: "manual", headers: { cookie: user.cookieHeader() } }); let loc = a.headers.get("location"); if (!loc) loc = (await a.json().catch(() => null))?.url;
  let final = loc; if (loc?.startsWith("http://localhost:57599/consent")) { const c = await user.post("/api/auth/oauth2/consent", { accept: true, oauth_query: new URL(loc).search.slice(1) }); final = c.json?.url ?? c.json?.redirect_uri; }
  const code = new URL(final).searchParams.get("code"); if (!code) throw new Error("no code: " + final);
  const tr = await fetch(asm.token_endpoint, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: REDIRECT, client_id: reg.json.client_id, code_verifier: verifier }) });
  const tok = await tr.json(); if (tr.status !== 200) throw new Error("token " + JSON.stringify(tok));
  const refresh = async (rt) => { const r = await fetch(asm.token_endpoint, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: rt, client_id: reg.json.client_id, resource: `${S.base}/mcp` }) }); return { status: r.status, json: await r.json().catch(() => null) }; };
  return { tok, asm, client: reg.json, refresh };
}
const callMcp = async (S, at) => (await fetch(`${S.base}/mcp`, { method: "POST", headers: { authorization: `Bearer ${at}`, "content-type": "application/json" }, body: "{}" })).status;
const settle = async (fn) => { try { return await fn(); } catch (e) { return { error: String(e.message).slice(0, 300) }; } };

// ---- 1. cookie cache
if (want("cache")) {
  const out = {};
  for (const [label, env] of [["cookieCache off (ADR-0039 setting)", {}], ["cookieCache on (control, maxAge 300)", { C_CACHE: "1" }]]) {
    const S = await startC(env);
    try {
      const { c, email } = await signedUp(S); const saved = c.cookieHeader(); const names = [...c.jar.keys()];
      const before = (await c.get("/private/me")).status;
      const so = await c.post("/api/auth/sign-out", {}); const t0 = (await new Client(S.base).get("/private/me", { cookie: saved })).status;
      await sleep(5000); const t5 = (await new Client(S.base).get("/private/me", { cookie: saved })).status;
      out[label] = { cookies: names.map((n) => n.replace(/\..*$/, "")), meBeforeSignOut: before, signOutStatus: so.status, replaySignedOutCookie_0s: t0, replaySignedOutCookie_5s: t5 };
    } finally { await S.stop(); }
    log(label, out[label]);
  }
  results.cache = out;
}
// ---- 2. refresh token reuse
if (want("reuse")) {
  const out = {};
  for (const [label, env] of [["mcp() default (no option)", {}], ["refreshTokenReuseInterval: 0", { C_REUSE: "0" }]]) {
    const S = await startC(env);
    try {
      const { c } = await signedUp(S); const { tok, refresh } = await getTokens(S, c);
      const rt = tok.refresh_token; const first = await refresh(rt); const second = await refresh(rt);
      const newRtFromFirst = first.json?.refresh_token; const useNew = newRtFromFirst ? await refresh(newRtFromFirst) : null;
      out[label] = { hadRefreshToken: !!rt, first: first.status, secondImmediateReuse: second.status, secondBody: second.status === 200 ? { sameRefreshToken: second.json.refresh_token === first.json.refresh_token } : second.json, newTokenFromFirstAfterReuseAttempt: useNew?.status ?? null, newTokenBody: useNew?.status === 200 ? "ok" : useNew?.json, browserSessionMeAfterReplayAttempt: (await c.get("/private/me")).status };
    } catch (e) { out[label] = { error: String(e.message).slice(0, 400) }; } finally { await S.stop(); }
    log(label, out[label]);
  }
  results.reuse = out;
}
// ---- 3. access token lifetime
if (want("ttl")) {
  const out = {};
  for (const [label, env] of [["default", {}], ["accessTokenExpiresIn: 60", { C_TTL: "60" }]]) {
    const S = await startC(env);
    try {
      const { c } = await signedUp(S); const { tok, refresh } = await getTokens(S, c); const at = tok.access_token; const claims = decodeJwt(at);
      const t0 = Date.now(); const r = { expires_in: tok.expires_in, jwt_exp_minus_iat: claims.exp - claims.iat, aud: claims.aud };
      r.mcp_at_0s = await callMcp(S, at);
      if (env.C_TTL) {
        await sleep(30_000); r.mcp_at_30s = await callMcp(S, at);
        const wait = claims.exp * 1000 - Date.now() + 1500; await sleep(Math.max(wait, 0)); r.mcp_after_exp_plus_1_5s = await callMcp(S, at); r.seconds_since_issue = Math.round((Date.now() - t0) / 1000);
        const rr = await refresh(tok.refresh_token); r.refresh_after_expiry = rr.status; if (rr.json?.access_token) r.new_access_token_works = await callMcp(S, rr.json.access_token);
      }
      out[label] = r;
    } catch (e) { out[label] = { error: String(e.message).slice(0, 400) }; } finally { await S.stop(); }
    log(label, out[label]);
  }
  results.ttl = out;
}
// ---- 4. dynamic client registration
if (want("dcr")) {
  const out = {};
  for (const [label, env] of [["DCR off (allowDynamicClientRegistration: false)", { C_DCR: "off" }], ["DCR on, session required", { C_DCR: "auth" }], ["DCR on, unauthenticated allowed", { C_DCR: "unauth" }]]) {
    const S = await startC(env);
    try {
      const { c } = await signedUp(S); const asm = await asmOf(S); const url = asm.registration_endpoint ?? `${S.base}/api/auth/oauth2/register`;
      const body = { client_name: "x", redirect_uris: [REDIRECT], token_endpoint_auth_method: "none", application_type: "native" };
      const post = async (jar) => { const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json", ...(jar ? { cookie: jar.cookieHeader(), origin: jar.origin } : {}) }, body: JSON.stringify(body) }); const t = await r.text(); return { status: r.status, body: t.slice(0, 160) }; };
      out[label] = { registration_endpoint_in_metadata: asm.registration_endpoint ?? null, anonymous: await post(null), withSession: await post(c) };
    } catch (e) { out[label] = { error: String(e.message).slice(0, 300) }; } finally { await S.stop(); }
    log(label, out[label]);
  }
  results.dcr = out;
}
// ---- 5. TOTP replay
if (want("totp")) {
  const out = {};
  const freshCode = async (secret) => { for (;;) { const left = 30 - (Math.floor(Date.now() / 1000) % 30); if (left > 8) return generate({ secret }); await sleep((left + 1) * 1000); } };
  const newUser = async (S) => { const { c, email } = await signedUp(S); const en = await c.post("/api/auth/two-factor/enable", { password: PW }); return { email, secret: new URL(en.json.totpURI).searchParams.get("secret"), c }; };
  const pending = async (S, email) => { const x = new Client(S.base); const r = await x.post("/api/auth/sign-in/email", { email, password: PW }); if (!r.json?.twoFactorRedirect) throw new Error("no 2fa redirect " + r.text); return x; };
  for (const [label, env] of [["library default", {}], ["with totp-replay-guard hook", { C_TOTP_FIX: "1" }]]) {
    const S = await startC(env);
    try {
      const r = {};
      { // A. activation path: verify-totp with a session (enrolment), then the same code used to sign in
        const u = await newUser(S); const code = await freshCode(u.secret); const act = await u.c.post("/api/auth/two-factor/verify-totp", { code });
        const x = await pending(S, u.email); const again = await x.post("/api/auth/two-factor/verify-totp", { code });
        r.enrolment_then_same_code_sign_in = { activation: act.status, signInWithSameCode: again.status };
      }
      { // B. sequential replay: skipVerificationOnEnable so the enrolment does not consume the code
        const u = await newUser(S); const code = await freshCode(u.secret); await u.c.post("/api/auth/two-factor/verify-totp", { code }); // enable
        await sleep(0);
        const x1 = await pending(S, u.email), x2 = await pending(S, u.email);
        const v1 = await x1.post("/api/auth/two-factor/verify-totp", { code }), v2 = await x2.post("/api/auth/two-factor/verify-totp", { code });
        r.sequential_signin_reuse_after_enrolment_code = { first: v1.status, second: v2.status, secondBody: v2.status >= 400 ? v2.text.slice(0, 100) : undefined };
      }
      out[label] = r;
    } catch (e) { out[label] = { error: String(e.stack).slice(0, 500) }; } finally { await S.stop(); }
    log(label, out[label]);
  }
  // C. clean sequential and parallel trials: 20 users each. Server runs with skipVerificationOnEnable (test-only) so the enrolment does not use up the code.
  for (const [label, env] of [["library default", {}], ["with totp-replay-guard hook", { C_TOTP_FIX: "1" }]]) {
    const S = await startC({ ...env, C_TOTP_SKIP: "1" });
    try {
      const N = 20; const seq = [], par = [];
      for (let i = 0; i < N; i++) {
        const u = await newUser(S); const code = await freshCode(u.secret);
        const x1 = await pending(S, u.email), x2 = await pending(S, u.email);
        const v1 = await x1.post("/api/auth/two-factor/verify-totp", { code }); const v2 = await x2.post("/api/auth/two-factor/verify-totp", { code });
        seq.push([v1.status, v2.status].join("/"));
        const u2 = await newUser(S); const c2 = await freshCode(u2.secret); const y1 = await pending(S, u2.email), y2 = await pending(S, u2.email);
        const [p1, p2] = await Promise.all([y1.post("/api/auth/two-factor/verify-totp", { code: c2 }), y2.post("/api/auth/two-factor/verify-totp", { code: c2 })]);
        par.push([p1.status, p2.status].sort().join("/"));
      }
      const tally = (a) => a.reduce((m, k) => ((m[k] = (m[k] ?? 0) + 1), m), {});
      out["trials: " + label] = { users: N, sequential_first_second: tally(seq), parallel_pair_statuses: tally(par) };
    } catch (e) { out["trials: " + label] = { error: String(e.stack).slice(0, 500) }; } finally { await S.stop(); }
    log("trials: " + label, out["trials: " + label]);
  }
  results.totp = out;
}
writeFileSync(ROOT + "/results/c-auth.json", JSON.stringify(results, null, 1));
process.exit(0);
