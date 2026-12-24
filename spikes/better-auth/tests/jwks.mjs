// JWKS verification by a separate process, including after the auth server is stopped (cached keys).
import fs from "node:fs"; import { spawn } from "node:child_process"; import readline from "node:readline"; import path from "node:path";
import { fileURLToPath } from "node:url"; import { startServer, Client, recorder, uniq, assert } from "./lib.mjs";
const dir = path.dirname(fileURLToPath(import.meta.url)); const { rows, run } = recorder();
const S = await startServer({ adapter: "fastify", db: "sqlite", port: 57002, env: {} }); const c = new Client(S.base); const e = uniq("jw");
await c.post("/api/auth/sign-up/email", { name: "j", email: e, password: "correct-horse-battery-1" }); const jwt = (await c.get("/api/auth/token")).json.token;
const v = spawn(process.execPath, [path.join(dir, "../app/verifier/verifier-service.mjs"), `${S.base}/api/auth/jwks`, S.base, S.base], { cwd: path.join(dir, "../app"), stdio: ["pipe", "pipe", "inherit"] });
const rl = readline.createInterface({ input: v.stdout }); const waiters = new Map(); rl.on("line", (l) => { const m = JSON.parse(l); waiters.get(m.id)?.(m); });
let n = 0; const ask = (token, plusMinutes) => new Promise((res) => { const id = ++n; waiters.set(id, res); v.stdin.write(JSON.stringify({ id, token, plusMinutes }) + "\n"); });
const [h, p, s] = jwt.split("."); const pl = JSON.parse(Buffer.from(p, "base64url")); pl.sub = "attacker";
await run("verifier process: valid JWT accepted (first call fetches JWKS)", async () => { const r = await ask(jwt); assert(r.ok, JSON.stringify(r)); return r; });
await run("verifier process: tampered payload rejected", async () => { const r = await ask(`${h}.${Buffer.from(JSON.stringify(pl)).toString("base64url")}.${s}`); assert(!r.ok, "accepted"); return r; });
await run("verifier process: expired (clock +16 min) rejected", async () => { const r = await ask(jwt, 16); assert(!r.ok && r.code === "ERR_JWT_EXPIRED", JSON.stringify(r)); return r; });
await S.stop();
await run("auth server STOPPED: cached JWKS still verifies a valid JWT (no DB, no auth server call)", async () => { const r = await ask(jwt); assert(r.ok, JSON.stringify(r)); return r; });
await run("auth server STOPPED: tampered still rejected", async () => { const r = await ask(`${h}.${Buffer.from(JSON.stringify(pl)).toString("base64url")}.${s}`); assert(!r.ok, "accepted"); return r; });
v.kill();
fs.writeFileSync(new URL("../results/jwks.json", import.meta.url), JSON.stringify({ date: new Date().toISOString(), rows }, null, 1)); console.log(`jwks ${rows.filter((r) => r.pass).length}/${rows.length}`);
