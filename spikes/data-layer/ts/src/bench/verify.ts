// Checks every seeded DB returns the expected shapes: 1 user, 20 areas, 200 recent quakes.
import { loadCandidate, NAMES } from "../candidates.js";
import { DB_TYPES } from "../shared/domain.js";
import { dataset, loadMeta } from "./data.js";

const ds = dataset(loadMeta().t0);
for (const db of DB_TYPES) for (const n of NAMES) {
  const dl = await (await loadCandidate(n)).open(db);
  const u = await dl.users.getById(ds.userIds[0]!);
  const a = await dl.areas.listByUser(ds.heavyIds[3]!, 20);
  const q = await dl.quakes.listRecent(new Date(Date.now() - 24 * 3600_000), 2.5, 200);
  const ok = u?.id === ds.userIds[0] && a.length === 20 && q.length === 200;
  console.log(`${ok ? "OK  " : "BAD "} ${db.padEnd(8)} ${n.padEnd(9)} user=${!!u} areas=${a.length} recent=${q.length}`);
  await dl.close();
}
process.exit(0);
