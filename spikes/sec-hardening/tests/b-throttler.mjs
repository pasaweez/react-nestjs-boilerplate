// B. Run: node tests/b-throttler.mjs   (needs docker redis sh-redis on 57500; ports 57510/57511 api instances)
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const start = async (name, port, env) => {
  const p = spawn(process.execPath, ["dist/b-app.js"], { cwd: ROOT, env: { ...process.env, INSTANCE: name, PORT: String(port), ...env }, stdio: ["ignore", "pipe", "pipe"] });
  let log = ""; p.stdout.on("data", (d) => (log += d)); p.stderr.on("data", (d) => (log += d));
  for (let i = 0; i < 100 && !log.includes("ready"); i++) { if (p.exitCode !== null) throw new Error("exit " + log); await new Promise((r) => setTimeout(r, 100)); }
  if (!log.includes("ready")) throw new Error("timeout " + log);
  return { port, stop: () => new Promise((r) => { p.once("exit", r); p.kill("SIGTERM"); }) };
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function scenario(label, env, { n = 30, headers = () => ({}) } = {}) {
  const prefix = "t" + Math.random().toString(36).slice(2, 8) + ":"; // isolate Redis keys per scenario (flush also done)
  await fetch("http://127.0.0.1:1/").catch(() => {});
  const a = await start("a", 57510, { ...env, REDIS_PREFIX: prefix }), b = await start("b", 57511, { ...env, REDIS_PREFIX: prefix });
  const rows = [];
  try {
    for (let i = 0; i < n; i++) {
      const inst = i % 2 === 0 ? a : b;
      const r = await fetch(`http://127.0.0.1:${inst.port}/v1/public/ping`, { headers: headers(i) });
      const body = r.status === 200 ? await r.json() : await r.text();
      rows.push({ i, instance: i % 2 === 0 ? "a" : "b", status: r.status, retryAfter: r.headers.get("retry-after"), ip: body?.ip, rl: [...r.headers].filter(([k]) => k.startsWith("x-ratelimit")).map(([k, v]) => `${k}=${v}`).join(",") });
    }
  } finally { await a.stop(); await b.stop(); }
  const c = (s) => rows.filter((r) => r.status === s).length;
  const res = { label, env, n, ok200: c(200), blocked429: c(429), other: rows.filter((r) => ![200, 429].includes(r.status)).length, retryAfterOn429: [...new Set(rows.filter((r) => r.status === 429).map((r) => r.retryAfter))], ips: [...new Set(rows.map((r) => r.ip).filter(Boolean))], firstRows: rows.slice(0, 3), row10_11: rows.slice(9, 12), instances200: { a: rows.filter((r) => r.status === 200 && r.instance === "a").length, b: rows.filter((r) => r.status === 200 && r.instance === "b").length } };
  console.log(JSON.stringify(res)); return res;
}
const out = [];
out.push(await scenario("redis storage, 2 instances, alternating", { STORAGE: "redis" }));
out.push(await scenario("in-memory storage, 2 instances, alternating", { STORAGE: "memory" }));
// client IP under trustProxy. Spoof: every request carries a different X-Forwarded-For.
const spoof = (i) => ({ "x-forwarded-for": `203.0.113.${i + 1}` });
out.push(await scenario("trustProxy=false + spoofed XFF (different per request), redis", { STORAGE: "redis", TRUST_PROXY: "false" }, { headers: spoof }));
out.push(await scenario("trustProxy=true (trust all) + spoofed XFF, redis", { STORAGE: "redis", TRUST_PROXY: "true" }, { headers: spoof }));
// limited trust: only the proxy at 127.0.0.1 is trusted; a real proxy appends the peer address to the client-supplied XFF
const viaProxy = (i) => ({ "x-forwarded-for": `203.0.113.${i + 1}, 198.51.100.7` });
out.push(await scenario("trustProxy='127.0.0.1' + client-spoofed XFF with proxy-appended real client 198.51.100.7, redis", { STORAGE: "redis", TRUST_PROXY: "127.0.0.1" }, { headers: viaProxy }));
out.push(await scenario("trustProxy='127.0.0.1' + XFF spoofed with NO proxy append (direct hit from a trusted peer), redis", { STORAGE: "redis", TRUST_PROXY: "127.0.0.1" }, { headers: spoof }));
// untrusted peer (trust list does not include the connecting address) + spoof
out.push(await scenario("trustProxy='10.0.0.1' (peer 127.0.0.1 NOT trusted) + spoofed XFF, redis", { STORAGE: "redis", TRUST_PROXY: "10.0.0.1" }, { headers: spoof }));
// hop-count trustProxy (a number): Fastify 5.12 trusts no proxy for a number (Nest docs warning)
out.push(await scenario("trustProxy=1 (hop count) + XFF with proxy-appended real client 198.51.100.7, redis", { STORAGE: "redis", TRUST_PROXY: "1" }, { headers: viaProxy }));
writeFileSync(path.join(ROOT, "results/b-throttler.json"), JSON.stringify(out, null, 1));
process.exit(0);
