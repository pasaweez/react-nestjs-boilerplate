// Run: CAND=kysely DB_TYPE=postgres node --test dist/test/contract.test.js   (both env vars optional)
import { loadCandidate, NAMES } from "../candidates.js";
import { DB_TYPES } from "../shared/domain.js";
import { runContract } from "../shared/contract.js";

const cands = process.env.CAND ? process.env.CAND.split(",") : [...NAMES];
const dbs = process.env.DB_TYPE ? process.env.DB_TYPE.split(",") : DB_TYPES;
for (const n of cands) {
  const c = await loadCandidate(n);
  for (const d of dbs) if (c.supports.includes(d as never)) runContract(c, d as never);
}
