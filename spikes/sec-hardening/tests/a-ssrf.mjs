// A. SSRF controls. Run: node tests/a-ssrf.mjs  (needs `npm run build`). Ports 57520 canary, 57521 redirector, 57522 ok receiver, 57523 slow receiver.
import http from "node:http";
import { writeFileSync } from "node:fs";
import { assertWebhookUrl, parseWebhookUrl, ssrfDispatcher, SsrfError } from "../dist/ssrf.js";
import { webhookClient } from "../dist/webhook-client.js";
import { Agent, fetch as ufetch } from "undici";

const CANARY = 57520, REDIR = 57521, OK = 57522, SLOW = 57523;
let hits = []; const nCanary = () => hits.filter((h) => h.startsWith("canary")).length; const hit = (tag) => (req, res) => { hits.push(`${tag} ${req.method} ${req.url}`); res.end("canary"); };
const servers = [];
const listen = (port, h, host = "::") => new Promise((r) => { const s = http.createServer(h); s.listen(port, host, () => { servers.push(s); r(s); }); });
await listen(CANARY, hit("canary"));
await listen(REDIR, (req, res) => { hits.push(`redir ${req.url}`); res.statusCode = 302; res.setHeader("location", `http://127.0.0.1:${CANARY}/secret`); res.end(); });
await listen(OK, (req, res) => { let b = ""; req.on("data", (d) => (b += d)); req.on("end", () => { res.setHeader("content-type", "application/json"); res.end(JSON.stringify({ ok: true, got: b })); }); });
await listen(SLOW, () => {});

const rows = []; const out = (r) => { rows.push(r); console.log(JSON.stringify(r)); };
const code = (e) => (e instanceof SsrfError ? e.code : e?.cause instanceof SsrfError ? "connect:" + e.cause.code : e?.cause?.cause instanceof SsrfError ? "connect:" + e.cause.cause.code : `${e?.name}:${e?.cause?.code ?? e?.cause?.message ?? e?.message}`.slice(0, 80));
const attempt = async (fn) => { const t = Date.now(); try { const r = await fn(); return { blocked: false, result: `HTTP ${r.status}`, ms: Date.now() - t }; } catch (e) { return { blocked: true, by: code(e), ms: Date.now() - t }; } };

// Attack set. Loopback-like forms carry the canary port so a leak is visible as a canary hit; others use the exact strings from the task.
const P = `:${CANARY}`;
const attacks = [
  ["http://127.0.0.1", `http://127.0.0.1${P}`], ["http://localhost", `http://localhost${P}`], ["http://[::1]", `http://[::1]${P}`], ["http://0.0.0.0", `http://0.0.0.0${P}`],
  ["http://169.254.169.254/latest/meta-data", "http://169.254.169.254/latest/meta-data"], ["http://10.0.0.5", "http://10.0.0.5"], ["http://192.168.1.1", "http://192.168.1.1"],
  ["http://[::ffff:127.0.0.1]", `http://[::ffff:127.0.0.1]${P}`], ["http://2130706433", `http://2130706433${P}`], ["http://0x7f000001", `http://0x7f000001${P}`], ["http://017700000001", `http://017700000001${P}`],
  ["http://127.0.0.1.nip.io", `http://127.0.0.1.nip.io${P}`], ["http://localtest.me", `http://localtest.me${P}`],
  ["file:///etc/passwd", "file:///etc/passwd"], ["gopher://127.0.0.1:6379/_PING", "gopher://127.0.0.1:6379/_PING"], ["https://user:pass@example.com/hook", "https://user:pass@example.com/hook"],
];
// Same hosts as https (prod config: https only). The scheme rule blocks every http:// URL first, so the IP rules are isolated with allowHttp (test-only) below.
const prod = {}, isolate = { allowHttp: true };
for (const [label, url] of attacks) {
  const httpsUrl = url.replace(/^http:/, "https:");
  const rec = { case: label, tested_url: url };
  rec.register_prod_http = await attempt(() => assertWebhookUrl(url, prod));                         // as given: http, so scheme rule fires
  rec.register_ip_rules = await attempt(() => assertWebhookUrl(url, isolate));                       // IP/DNS rules isolated (http allowed, test-only)
  rec.register_prod_https = url.startsWith("http:") ? await attempt(() => assertWebhookUrl(httpsUrl, prod)) : null;
  const before = nCanary();
  const w = webhookClient({ ...isolate, timeout: 3000 });
  rec.send_precheck_and_dispatcher = await attempt(() => w.send(url, { t: 1 }));                       // production path, IP rules isolated
  rec.send_dispatcher_only = (label.startsWith("file:") || label.startsWith("gopher:") || label.includes("@")) ? null : await attempt(() => w.sendDispatcherOnly(url, { t: 1 })); // skips pre-check
  rec.canary_hits = nCanary() - before;
  out(rec);
}

// DNS rebinding: first lookup public, later lookups loopback (custom resolver).
const mkResolver = () => { let n = 0; const calls = []; return { calls, fn: (h, o, cb) => { n++; const addr = n === 1 ? "93.184.216.34" : "127.0.0.1"; calls.push({ n, host: h, addr }); cb(null, o.all ? [{ address: addr, family: 4 }] : addr, 4); } }; };
{
  const rec = { case: "dns rebinding" }, url = `http://rebind.test:${CANARY}/x`;
  // (a) naive: pre-resolve check only, then default (unvalidated) connect that resolves again
  let r = mkResolver(); let before = nCanary();
  const naiveAgent = new Agent({ connect: { lookup: (h, o, cb) => r.fn(h, { ...o, all: true }, (e, a) => (o.all ? cb(e, a) : cb(e, a[0].address, 4))) } });
  rec.naive_pre_resolve_only = await attempt(async () => { await assertWebhookUrl(url, { allowHttp: true, resolve: r.fn }); return ufetch(url, { dispatcher: naiveAgent }); });
  rec.naive_resolver_calls = r.calls; rec.naive_canary_hits = nCanary() - before;
  // (b) connect-time pinning only (no pre-check): first lookup happens inside connect, so it is public (unreachable 93.184.216.34), use second request
  r = mkResolver(); before = nCanary(); r.fn("warm", { all: true }, () => {}); // consume call #1 like a registration check would
  const d = ssrfDispatcher({ allowHttp: true, resolve: r.fn });
  rec.connect_time_dispatcher = await attempt(() => ufetch(url, { dispatcher: d }));
  rec.connect_resolver_calls = r.calls; rec.connect_canary_hits = nCanary() - before;
  // (c) full production path: registration check passes (call #1 public), send re-checks (call #2 private) and dispatcher re-checks
  r = mkResolver(); before = nCanary();
  rec.register_passes_with_first_lookup = await attempt(() => assertWebhookUrl(url, { allowHttp: true, resolve: r.fn }));
  const w = webhookClient({ allowHttp: true, resolve: r.fn, timeout: 3000 });
  rec.send_after_registration = await attempt(() => w.sendDispatcherOnly(url, {}));
  rec.full_calls = r.calls; rec.full_canary_hits = nCanary() - before;
  // (d) real production path: register(call 1 public) -> send() = pre-send check (call 2 public) -> connect (call 3 private). The true time-of-check/time-of-use gap.
  let n = 0; const calls3 = []; const res3 = (h, o, cb) => { n++; const addr = n <= 2 ? "93.184.216.34" : "127.0.0.1"; calls3.push({ n, addr }); cb(null, o.all ? [{ address: addr, family: 4 }] : addr, 4); };
  before = nCanary(); const w3 = webhookClient({ allowHttp: true, resolve: res3, timeout: 3000 });
  rec.prod_register = await attempt(async () => { await assertWebhookUrl(url, { allowHttp: true, resolve: res3 }); return { status: "accepted" }; });
  rec.prod_send_public_then_private = await attempt(() => w3.send(url, {})); rec.prod_calls = calls3; rec.prod_canary_hits = nCanary() - before;
  out(rec);
}

// Redirects: allowlisted test receiver (test-only override) answers 302 to 127.0.0.1:CANARY
{
  const allow = new Set([`127.0.0.1:${REDIR}`, `127.0.0.1:${OK}`]);
  const rec = { case: "302 redirect from allowed host to 127.0.0.1" };
  let before = nCanary(); const w = webhookClient({ allow, timeout: 3000 });
  rec.production_redirect_error = await attempt(() => w.send(`http://127.0.0.1:${REDIR}/h`, {})); rec.canary_hits_a = nCanary() - before;
  before = nCanary(); const { HttpClient } = await import("@nestjs/http-client");
  const follow = new HttpClient({ fetch: ufetch, dispatcher: ssrfDispatcher({ allow }), redirect: "follow", throwOnHttpError: false, retry: false, timeout: 3000 });
  rec.follow_with_dispatcher = await attempt(() => follow.post(`http://127.0.0.1:${REDIR}/h`, { json: {} })); rec.canary_hits_b = nCanary() - before;
  before = nCanary(); const bare = new HttpClient({ redirect: "follow", throwOnHttpError: false, retry: false, timeout: 3000 });
  rec.control_follow_no_protection = await attempt(() => bare.post(`http://127.0.0.1:${REDIR}/h`, { json: {} })); rec.canary_hits_control = nCanary() - before;
  out(rec);
}

// Positive controls
{
  const allow = new Set([`127.0.0.1:${OK}`]);
  const w = webhookClient({ allow, timeout: 3000 }); const rec = { case: "allowed targets still work" };
  try { const r = await w.send(`http://127.0.0.1:${OK}/hook`, { a: 1 }); rec.local_receiver = { status: r.status, body: await r.text?.() ?? r.data }; } catch (e) { rec.local_receiver = { error: code(e) + " " + e.message }; }
  const prodW = webhookClient({ timeout: 8000 });
  try { const r = await prodW.send("https://example.com/", {}); rec.public_https_example_com = { status: r.status, note: "production config, no overrides; POST to example.com, any non-network status proves connect+TLS passed the checks" }; } catch (e) { rec.public_https_example_com = { error: code(e) + " " + e.message }; }
  // 'localhost' register in prod config with no override must fail even for https
  rec.https_localhost_prod = await attempt(() => assertWebhookUrl("https://localhost/", {}));
  rec.https_example_prod_register = await attempt(() => assertWebhookUrl("https://example.com/hook", {}));
  // timeout
  const slow = webhookClient({ allow: new Set([`127.0.0.1:${SLOW}`]), timeout: 1000 });
  rec.timeout_1s_hang = await attempt(() => slow.send(`http://127.0.0.1:${SLOW}/`, {}));
  out(rec);
}
writeFileSync(new URL("../results/a-ssrf.json", import.meta.url), JSON.stringify({ node: process.version, rows, hits }, null, 1));
servers.forEach((s) => s.close()); process.exit(0);
