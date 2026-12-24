// BEGIN IMMEDIATE throws (another process holds the write lock > busy_timeout). Do later transactions still start?
import { spawn } from "node:child_process";
import { open, fresh, short, type Variant } from "./lib.ts";
const keep = setInterval(() => {}, 1000);
for (const [v, o] of [["mutex", { immediate: true }], ["fix", { immediate: true }], ["mutex", { lockFirst: true }]] as const) {
  const file = fresh(`wedge-${v}-${Object.keys(o)}`);
  const { prisma } = await open(v, file, o);
  const run = () => prisma.$transaction(async (t) => { await t.task.count(); }).then(() => "ok", short);
  // the lock holder is a separate process, like a second api instance
  const other = spawn(process.execPath, ["-e", `const D=require("better-sqlite3");const d=new D(process.argv[1]);d.exec("BEGIN IMMEDIATE");console.log("LOCKED");process.stdin.once("data",()=>{d.exec("COMMIT");process.exit(0)})`, file], { stdio: ["pipe", "pipe", "inherit"] });
  await new Promise((r) => other.stdout.once("data", r));
  let ticks = 0; const tick = setInterval(() => ticks++, 100);
  const t0 = Date.now();
  const first = await run();
  const blockedMs = Date.now() - t0;
  clearInterval(tick); const gone = new Promise((r) => other.once("exit", r)); other.stdin.write("go\n"); await gone;
  console.log(JSON.stringify({ v, ...o, whileLocked: first.slice(0, 90), blockedMs, timerTicksDuringWait: ticks, afterUnlock1: (await run()).slice(0, 90), afterUnlock2: (await run()).slice(0, 90) }));
}
clearInterval(keep); process.exit(0);
