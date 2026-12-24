// Rate limit, cookie cache revocation delay, secure-cookie flags. node extras.mjs <adapter>
import fs from "node:fs";
import { startServer, Client, recorder, assert, eq, sessionCookie, uniq } from "./lib.mjs";
const adapter = process.argv[2] ?? "fastify"; const PW = "correct-horse-battery-1";
const { rows, run } = recorder();
const mk = async (S, e) => { const c = new Client(S.base); await c.post("/api/auth/sign-up/email", { name: "x", email: e, password: PW }); return c; };

// ---- rate limit (enabled; defaults)
{ const S = await startServer({ adapter, db: "sqlite", port: 57006, env: { BA_RATE_LIMIT: "1" } }); const e = uniq("rl"); await mk(S, e);
  await run("rate limit: 12 wrong-password sign-ins in a row (defaults, enabled)", async () => {
    const codes = []; let first429 = null, hdr = null; for (let i = 1; i <= 12; i++) { const r = await new Client(S.base).post("/api/auth/sign-in/email", { email: e, password: "wrong-password-" + i }); codes.push(r.status); if (r.status === 429 && !first429) { first429 = i; hdr = Object.fromEntries([...r.headers].filter(([k]) => /retry|ratelimit/i.test(k))); } }
    assert(first429, "no 429 seen: " + codes); return { codes, first429AtAttempt: first429, headers: hdr, note: "docs: /sign-in/email = 3 per 10 s" };
  });
  await run("rate limit: correct password also blocked while window is hot; recovers after window", async () => {
    const blocked = await new Client(S.base).post("/api/auth/sign-in/email", { email: e, password: PW }); await new Promise((r) => setTimeout(r, 11000)); const after = await new Client(S.base).post("/api/auth/sign-in/email", { email: e, password: PW }); return { duringWindow: blocked.status, after11s: after.status };
  });
  await run("rate limit: spoofed X-Forwarded-For does not reset counter (ipAddressHeaders=[x-client-ip] set by server)", async () => {
    const codes = []; for (let i = 0; i < 5; i++) { const r = await new Client(S.base).post("/api/auth/sign-in/email", { email: e, password: "bad-" + i }, { headers: { "x-forwarded-for": `9.9.9.${i}` } }); codes.push(r.status); } return codes;
  });
  await run("rate limit: a different account from the same IP is also throttled (limit is per IP+path, not per account)", async () => { const e2 = uniq("rl2"); const c = await new Client(S.base).post("/api/auth/sign-in/email", { email: e2, password: "bad-1" }); return { status: c.status }; });
  const warn = S.log().split("\n").filter((l) => /address|IP/i.test(l)).slice(0, 3); rows.push({ name: "log lines about IP address", pass: true, detail: warn }); await S.stop(); }

// ---- same server with default ip header config (X-Forwarded-For trusted by default): spoofing check done by a second instance
// ---- cookie cache: revocation delay
{ const S = await startServer({ adapter, db: "sqlite", port: 57007, env: { BA_COOKIE_CACHE: "1" } }); const e = uniq("cc"); const c = await mk(S, e);
  await run("cookie cache ON (maxAge 300 s): private route OK, then sign-out; replay saved cookies (token + session_data)", async () => {
    const me = await c.get("/private/me"); eq(me.status, 200); const saved = c.cookieHeader(); const names = [...c.jar.keys()];
    await c.post("/api/auth/sign-out", {}); const t0 = Date.now(); const r0 = await new Client(S.base).get("/private/me", { headers: { cookie: saved } }); await new Promise((r) => setTimeout(r, 5000)); const r5 = await new Client(S.base).get("/private/me", { headers: { cookie: saved } });
    return { cookiesHeld: names, replayAtT0: r0.status, replayAtT5s: r5.status, ms: Date.now() - t0, reading: "200 after sign-out means the stateless cookie cache outlives the DB row (up to maxAge)" };
  });
  await S.stop(); }

// ---- production-like cookies
{ const S = await startServer({ adapter, db: "sqlite", port: 57008, env: { BA_SECURE_COOKIES: "1" } }); const e = uniq("sc");
  await run("useSecureCookies=true: Set-Cookie flags", async () => { const r = await new Client(S.base).post("/api/auth/sign-up/email", { name: "x", email: e, password: PW }); return r.setCookie; });
  await run("Secure cookie over plain http from Node client (jar replay works because test jar ignores Secure)", async () => { return "n/a: browser behaviour measured in browser.mjs"; });
  await S.stop(); }
fs.writeFileSync(new URL(`../results/extras-${adapter}.json`, import.meta.url), JSON.stringify({ adapter, date: new Date().toISOString(), rows }, null, 1));
console.log(`extras ${adapter}: ${rows.filter((r) => r.pass).length}/${rows.length}`);
