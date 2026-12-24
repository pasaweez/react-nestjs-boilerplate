import { loadCandidate } from "../dist/candidates.js";
import { UNIQUE_LOG } from "../../p8/dist/sqlite.js";
const c = await loadCandidate("prisma8"); await c.setup("sqlite"); const dl = await c.open("sqlite");
await dl.users.create("a@b.io");
try { await dl.users.create("a@b.io"); } catch (e) { console.log("wrapped", e.constructor.name); }
const e = UNIQUE_LOG[0];
console.log("fields", JSON.stringify({kind:e.kind,sqlState:e.sqlState,constraint:e.constraint,table:e.table,column:e.column,detail:e.detail}));console.log(e.constructor.name, JSON.stringify({code:e.code,name:e.name,message:e.message,meta:e.meta,cause:e.cause&&{n:e.cause.constructor.name,code:e.cause.code,m:e.cause.message}}, null, 1));
// FK violation
try { await dl.areas.create({userId:"ffffffffffffffffffffffff",name:"x",lat:1,lon:1,radiusKm:1,minMagnitude:1}); console.log("FK not enforced"); } catch(e){ console.log("FK error:", e.code, e.message.slice(0,200)); }
await dl.close();
