// Browser drivers (Playwright + system-installed Chromium): cross-site cookies, passkeys (CDP virtual authenticator), OIDC social login.
import fs from "node:fs"; import { spawn } from "node:child_process"; import path from "node:path";
import { startServer, Client, recorder, assert, eq, uniq, dbHandle, req, APP } from "./lib.mjs";
const { chromium } = req("playwright-core"); const adapter = process.argv[2] ?? "fastify"; const PW = "correct-horse-battery-1";
const { rows, run } = recorder();
const spa = spawn(process.execPath, [path.join(APP, "spa/serve.mjs")], { env: { ...process.env, SPA_PORT: "57020" }, stdio: "ignore" }); await new Promise((r) => setTimeout(r, 600));
const browser = await chromium.launch({ headless: true });
const newPage = async (ctxOpts = {}) => { const ctx = await browser.newContext(ctxOpts); await ctx.route(/fonts\.googleapis|fonts\.gstatic/, (r) => r.abort()); const page = await ctx.newPage(); page.setDefaultTimeout(15000); return { ctx, page }; };
const cookiesOf = async (ctx) => (await ctx.cookies()).map((c) => ({ name: c.name, domain: c.domain, sameSite: c.sameSite, secure: c.secure, httpOnly: c.httpOnly }));
rows.push({ name: "browser", pass: true, detail: { version: browser.version(), headless: true } });

// ---------- cross-origin cookies from the SPA
async function crossOrigin(label, spaHost, env) {
  const S = await startServer({ adapter, db: "sqlite", port: 57002, env: { SPA_ORIGIN: `http://${spaHost}:57020`, ...env } }); const e = uniq("co");
  await run(`SPA at ${spaHost}:57020 -> API localhost:57002 [${label}]: sign-up, then /private/me with credentials:include`, async () => {
    const { ctx, page } = await newPage(); await page.goto(`http://${spaHost}:57020/?api=http://localhost:57002`);
    const su = await page.evaluate(async (e) => { const r = await window.ba.signUp.email({ name: "x", email: e, password: "correct-horse-battery-1" }); return { err: r.error?.message ?? null, id: r.data?.user?.id ?? null }; }, e);
    const me = await page.evaluate(() => window.apiFetch("/private/me")); const ck = await cookiesOf(ctx);
    await ctx.close(); return { signUp: su, privateMe: me.status, cookiesInBrowser: ck };
  });
  await run(`  same SPA: preflight + untrusted origin check from the browser [${label}]`, async () => { const { ctx, page } = await newPage(); await page.goto(`http://${spaHost}:57020/?api=http://localhost:57002`); const r = await page.evaluate(async () => { try { const x = await fetch("http://localhost:57002/public/weather", { credentials: "include" }); return x.status; } catch (er) { return "blocked: " + er.message; } }); await ctx.close(); return { publicRoute: r }; });
  await S.stop();
}
await crossOrigin("default Lax, same-site (localhost ports differ)", "localhost", {});
await crossOrigin("default Lax, cross-site (127.0.0.1 -> localhost)", "127.0.0.1", {});
await crossOrigin("SameSite=None + Secure, cross-site", "127.0.0.1", { BA_SAMESITE: "none", BA_SECURE_COOKIES: "1" });
await crossOrigin("SameSite=None only (no Secure), cross-site", "127.0.0.1", { BA_SAMESITE: "none" });

// ---------- passkeys
{ const S = await startServer({ adapter, db: "sqlite", port: 57002, env: {} }); const DB = await dbHandle(S); const e = uniq("pk"); const { ctx, page } = await newPage(); await page.goto(`http://localhost:57020/?api=http://localhost:57002`);
  const cdp = await ctx.newCDPSession(page); let authId;
  await run("passkey: virtual authenticator (CDP WebAuthn.addVirtualAuthenticator) in headless Chromium", async () => { await cdp.send("WebAuthn.enable"); const r = await cdp.send("WebAuthn.addVirtualAuthenticator", { options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } }); authId = r.authenticatorId; return { authId }; });
  await run("passkey: sign up with password (passkey registration needs a session)", async () => { const r = await page.evaluate(async (e) => { const x = await window.ba.signUp.email({ name: "pk", email: e, password: "correct-horse-battery-1" }); return x.error?.message ?? "ok"; }, e); eq(r, "ok"); });
  await run("passkey: register (ba.passkey.addPasskey)", async () => { const r = await page.evaluate(async () => { const x = await window.ba.passkey.addPasskey({ name: "virtual" }); return { err: x.error ? { code: x.error.code, message: x.error.message, status: x.error.status } : null, data: x.data ? Object.keys(x.data) : null }; }); const creds = (await cdp.send("WebAuthn.getCredentials", { authenticatorId: authId })).credentials; const u = await DB.row("user", { email: e }); const pk = await DB.row("passkey", { userId: u.id }); assert(!r.err && creds.length === 1 && pk, JSON.stringify({ r, creds: creds.length, pk: !!pk })); return { credentialsOnAuthenticator: creds.length, rowFields: Object.keys(pk), deviceType: pk.deviceType, counter: pk.counter, transports: pk.transports }; });
  await run("passkey: sign out, then sign in with passkey (ba.signIn.passkey) -> session", async () => { await page.evaluate(() => window.ba.signOut()); const before = await page.evaluate(() => window.apiFetch("/private/me")); eq(before.status, 401); const r = await page.evaluate(async () => { const x = await window.ba.signIn.passkey(); return { err: x.error ? { code: x.error.code, message: x.error.message } : null, user: x.data?.session ? "session" : Object.keys(x.data ?? {}) }; }); assert(!r.err, JSON.stringify(r)); const me = await page.evaluate(() => window.apiFetch("/private/me")); eq(me.status, 200); const creds = (await cdp.send("WebAuthn.getCredentials", { authenticatorId: authId })).credentials; return { signIn: r, privateMe: me.status, signCountOnAuthenticator: creds[0].signCount }; });
  await run("passkey: authenticator with user verification FAILED is rejected", async () => { await page.evaluate(() => window.ba.signOut()); await cdp.send("WebAuthn.setUserVerified", { authenticatorId: authId, isUserVerified: false }); const r = await page.evaluate(async () => { const x = await window.ba.signIn.passkey(); return x.error ? { code: x.error.code, message: x.error.message } : "ok"; }); const me = await page.evaluate(() => window.apiFetch("/private/me")); await cdp.send("WebAuthn.setUserVerified", { authenticatorId: authId, isUserVerified: true }); return { result: r, privateMe: me.status }; });
  await run("passkey: credential removed from authenticator -> sign-in fails", async () => { await page.evaluate(() => window.ba.signOut()); const creds = (await cdp.send("WebAuthn.getCredentials", { authenticatorId: authId })).credentials; await cdp.send("WebAuthn.removeCredential", { authenticatorId: authId, credentialId: creds[0].credentialId }); const r = await page.evaluate(async () => { const x = await window.ba.signIn.passkey(); return x.error ? { code: x.error.code, message: x.error.message } : "ok"; }); const me = await page.evaluate(() => window.apiFetch("/private/me")); assert(me.status === 401, "signed in without credential"); return { result: r, privateMe: me.status }; });
  await run("passkey: what is NOT covered headless", async () => "conditional UI / autofill (mediation: conditional), real platform authenticators (Touch ID), cross-device (hybrid/QR) flows; only CTAP2 internal virtual device tested");
  await DB.close(); await ctx.close(); await S.stop(); }

// ---------- generic OAuth (mock OIDC) : redirect flow, account linking, state tamper
{ const S = await startServer({ adapter, db: "sqlite", port: 57002, env: {} }); const DB = await dbHandle(S);
  if (/Discovery fetch failed|PROVIDER_NOT_FOUND|skipped/.test(S.log())) rows.push({ name: "OIDC discovery at boot", pass: false, error: S.log().split("\n").filter((l) => /Discovery|skipped/.test(l)).join(" | ") });
  const login = async (page, startUrl, claims) => { await page.goto(startUrl, { waitUntil: "domcontentloaded" }); await page.fill('input[name="username"]', claims.sub ?? claims.email); await page.fill('textarea[name="claims"]', JSON.stringify(claims)); await Promise.all([page.waitForURL((u) => !u.toString().startsWith("http://localhost:57030/")), page.click('input[type="submit"]')]); };
  const start = async (page) => page.evaluate(async () => { const r = await fetch(window.api + "/api/auth/sign-in/social", { method: "POST", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify({ provider: "mock", callbackURL: location.origin + "/?done=1", errorCallbackURL: location.origin + "/?err=1" }) }); return { status: r.status, body: await r.json() }; });
  const e1 = uniq("oidc");
  await run("OIDC: full redirect flow, new user (authorize -> mock login -> callback -> SPA with session cookie)", async () => {
    const { ctx, page } = await newPage(); await page.goto("http://localhost:57020/?api=http://localhost:57002"); const s = await start(page); assert(s.body.url, JSON.stringify(s)); const u = new URL(s.body.url);
    const params = Object.fromEntries(u.searchParams); await login(page, s.body.url, { sub: "sub-" + e1, email: e1, email_verified: true, name: "Oidc User" });
    const url = page.url(); const me = await page.evaluate(() => window.apiFetch("/private/me")); const user = await DB.row("user", { email: e1 }); const acc = await DB.row("account", { userId: user.id, providerId: "mock" }); await ctx.close();
    assert(me.status === 200 && acc, JSON.stringify({ url, me, acc: !!acc })); return { authorizeParams: { response_type: params.response_type, scope: params.scope, code_challenge_method: params.code_challenge_method, hasState: !!params.state, hasNonce: !!params.nonce, redirect_uri: params.redirect_uri }, landedOn: url, privateMe: me.status, accountRowFields: Object.keys(acc) };
  });
  const e2 = uniq("link"); const pw = new Client(S.base); await pw.post("/api/auth/sign-up/email", { name: "Local", email: e2, password: PW }); const localUser = (await DB.row("user", { email: e2 })).id;
  await run("OIDC: existing email/password user whose email is NOT verified + provider email_verified=true -> not linked (account_not_linked)", async () => {
    const { ctx, page } = await newPage(); await page.goto("http://localhost:57020/?api=http://localhost:57002"); const s = await start(page); await login(page, s.body.url, { sub: "sub-" + e2, email: e2, email_verified: true, name: "Local" });
    const me = await page.evaluate(() => window.apiFetch("/private/me")); const landed = page.url(); await ctx.close(); assert(me.status === 401 && /account_not_linked/.test(landed), `unexpected: ${me.status} ${landed}`); return { privateMe: me.status, landedOn: landed, note: "no silent takeover or merge; link needs the local email verified (or trustedProviders)" };
  });
  const e2b = uniq("linkv"); await new Client(S.base).post("/api/auth/sign-up/email", { name: "LocalV", email: e2b, password: PW }); if (DB.kind === "sqlite") DB.raw.prepare("UPDATE user SET emailVerified=1 WHERE email=?").run(e2b); else await DB.raw.collection("user").updateOne({ email: e2b }, { $set: { emailVerified: true } }); const localV = (await DB.row("user", { email: e2b })); 
  await run("OIDC: linking when the LOCAL email is also verified and provider email_verified=true -> same user id", async () => {
    const { ctx, page } = await newPage(); await page.goto("http://localhost:57020/?api=http://localhost:57002"); const s = await start(page); await login(page, s.body.url, { sub: "sub-" + e2b, email: e2b, email_verified: true, name: "LocalV" });
    const me = await page.evaluate(() => window.apiFetch("/private/me")); const landed = page.url(); await ctx.close(); const body = JSON.parse(me.text); assert(body.id === (localV.id ?? localV._id), `not linked (landed ${landed}) ${me.text}`); return { sameUserId: true, landedOn: landed };
  });
  const e3 = uniq("unver"); const pw3 = new Client(S.base); await pw3.post("/api/auth/sign-up/email", { name: "Local3", email: e3, password: PW });
  await run("OIDC: same email but provider email_verified=false -> must NOT link", async () => {
    const { ctx, page } = await newPage(); await page.goto("http://localhost:57020/?api=http://localhost:57002"); const s = await start(page); await login(page, s.body.url, { sub: "sub-" + e3, email: e3, email_verified: false, name: "Local3" });
    const me = await page.evaluate(() => window.apiFetch("/private/me")); const landed = page.url(); await ctx.close(); assert(me.status === 401, "session created for unverified email: " + me.text); return { privateMe: me.status, landedOn: landed };
  });
  await run("OIDC: state parameter tampered on callback -> rejected, no session (control: untampered state succeeds)", async () => {
    const attempt = async (tamper) => {
      const c = new Client(S.base); const st = await c.post("/api/auth/sign-in/social", { provider: "mock", callbackURL: "http://localhost:57020/?done=1", errorCallbackURL: "http://localhost:57020/?err=1" }); const url = st.json.url;
      const form = new URLSearchParams({ username: "u-" + tamper, claims: JSON.stringify({ sub: "sub-" + uniq(), email: uniq("tm"), email_verified: true }) });
      const r = await fetch(url, { method: "POST", redirect: "manual", headers: { "content-type": "application/x-www-form-urlencoded" }, body: form }); const loc = new URL(r.headers.get("location"));
      if (tamper) { const sv = loc.searchParams.get("state"); loc.searchParams.set("state", sv.slice(0, -2) + (sv.endsWith("AA") ? "BB" : "AA")); }
      const cb = await c.f("GET", loc.pathname + loc.search, undefined, { origin: null }); const me = await c.get("/private/me"); return { callbackStatus: cb.status, location: cb.headers.get("location"), privateMe: me.status };
    };
    const control = await attempt(false), tampered = await attempt(true); assert(control.privateMe === 200, "control failed " + JSON.stringify(control)); assert(tampered.privateMe === 401, "tampered accepted " + JSON.stringify(tampered)); return { control, tampered };
  });
  await run("OIDC: callback with missing state -> rejected", async () => { const r = await fetch(S.base + "/api/auth/callback/mock?code=abc", { redirect: "manual" }); return { status: r.status, location: r.headers.get("location") }; });
  await DB.close(); await S.stop(); }
await browser.close(); spa.kill();
fs.writeFileSync(new URL(`../results/browser-${adapter}.json`, import.meta.url), JSON.stringify({ adapter, date: new Date().toISOString(), rows }, null, 1));
console.log(`browser ${adapter}: ${rows.filter((r) => r.pass).length}/${rows.length}`);
