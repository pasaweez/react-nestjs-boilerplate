// Summarise a .cpuprofile: self time by package and by function. Usage: node src/analyze-prof.mjs <file.cpuprofile> [topN]
import { readFileSync } from "node:fs";

const prof = JSON.parse(readFileSync(process.argv[2], "utf8"));
const topN = Number(process.argv[3] ?? 25);
const byId = new Map(prof.nodes.map((n) => [n.id, n]));
const parent = new Map();
for (const n of prof.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
const self = new Map();
prof.samples.forEach((id, i) => self.set(id, (self.get(id) ?? 0) + (prof.timeDeltas[i] ?? 0)));

function group(cf) {
  const u = cf.url ?? "", f = cf.functionName;
  if (f === "(idle)") return "idle";
  if (f === "(garbage collector)") return "GC";
  if (f === "(program)") return "(program) native/VM";
  if (f === "(root)") return "(root)";
  let m;
  if ((m = u.match(/node_modules\/@mikro-orm\/core\/(.*)$/))) {
    const p = m[1];
    if (/^hydration|ObjectHydrator|entity\/EntityFactory|EntityHelper|WrappedEntity/.test(p) || p.includes("Hydrator")) return "@mikro-orm/core: hydration / entity factory";
    if (p.startsWith("unit-of-work/IdentityMap") || p.includes("IdentityMap")) return "@mikro-orm/core: identity map";
    if (p.startsWith("unit-of-work")) return "@mikro-orm/core: unit of work / change sets";
    if (p.startsWith("EntityManager")) return "@mikro-orm/core: EntityManager";
    if (p.startsWith("utils/QueryHelper") || p.startsWith("utils/Utils") || p.startsWith("utils/clone") || p.startsWith("utils/Cursor")) return "@mikro-orm/core: utils (QueryHelper/Utils/clone)";
    if (p.startsWith("metadata")) return "@mikro-orm/core: metadata";
    if (p.startsWith("drivers")) return "@mikro-orm/core: drivers";
    return "@mikro-orm/core: other (" + p.split("/")[0] + ")";
  }
  if (u.includes("node_modules/@mikro-orm/sql/") || u.includes("node_modules/@mikro-orm/sqlite/")) {
    const p = u.split("node_modules/@mikro-orm/")[1];
    if (/plugin|transformer/.test(p)) return "@mikro-orm/sql: kysely plugin";
    if (/query\/(QueryBuilder|Native|Criteria)|NativeQueryBuilder/.test(p)) return "@mikro-orm/sql: query building (SQL text)";
    return "@mikro-orm/sql+sqlite: driver/connection/platform";
  }
  if (u.includes("node_modules/kysely/")) return u.includes("dialect/sqlite/sqlite-driver") && f === "executeQuery" ? "DB DRIVER: kysely sqlite-driver executeQuery (native stmt.all: SQLite + row to object)" : "kysely: query compile / transforms / other";
  if (u.includes("node_modules/better-sqlite3/")) return "DB DRIVER: better-sqlite3 (prepare + wrappers)";
  if (u.startsWith("node:")) return "node internals";
  if (u === "") return null; // resolved from the caller in main loop
  if (u.includes("/src/")) return "bench harness";
  return "other: " + u.split("/").slice(-2).join("/");
}

const total = [...self.values()].reduce((a, b) => a + b, 0);
const busy = total - [...self].filter(([id]) => byId.get(id).callFrame.functionName === "(idle)").reduce((a, [, v]) => a + v, 0);
const groups = new Map(), funcs = new Map(), natives = new Map();
for (const [id, us] of self) {
  const cf = byId.get(id).callFrame;
  let g = group(cf), caller = null;
  if (g === null) {
    let p = parent.get(id);
    while (p && (byId.get(p).callFrame.url ?? "") === "") p = parent.get(p);
    const pf = p ? byId.get(p).callFrame : null;
    const pg = pf ? group(pf) : "unknown";
    caller = pf ? `${pf.functionName || "(anonymous)"} in ${pg}` : "unknown";
    g = pg.startsWith("DB DRIVER") ? "DB DRIVER: native code called from better-sqlite3/kysely (stmt.all/prepare/step, SQLite itself)" : `native builtins called from: ${pg}`;
    natives.set(caller, (natives.get(caller) ?? 0) + us);
  }
  groups.set(g, (groups.get(g) ?? 0) + us);
  const key = `${cf.functionName || "(anonymous)"} ${(cf.url ?? "").replace(/^.*node_modules\//, "").replace(/^file:.*\/src\//, "src/")}:${cf.lineNumber + 1}`;
  funcs.set(key, (funcs.get(key) ?? 0) + us);
}
const pct = (x) => ((100 * x) / busy).toFixed(1) + "%";
console.log(`profile ${process.argv[2]}\ntotal sampled ${(total / 1e3).toFixed(0)} ms, busy (excl idle) ${(busy / 1e3).toFixed(0)} ms`);
console.log("\nBy group (self time, % of busy):");
for (const [g, v] of [...groups].filter(([g]) => g !== "idle").sort((a, b) => b[1] - a[1])) console.log(`  ${pct(v).padStart(6)}  ${(v / 1e3).toFixed(0).padStart(6)} ms  ${g}`);
console.log("\nNative (no-url) self time by calling JS function:");
for (const [k, v] of [...natives].sort((a, b) => b[1] - a[1]).slice(0, 8)) console.log(`  ${pct(v).padStart(6)}  ${k}`);
console.log(`\nTop ${topN} functions by self time:`);
for (const [k, v] of [...funcs].filter(([k]) => !k.startsWith("(idle)")).sort((a, b) => b[1] - a[1]).slice(0, topN)) console.log(`  ${pct(v).padStart(6)}  ${k}`);
