import { loadCandidate } from "../dist/candidates.js";
import { UNIQUE_LOG } from "../../p8/dist/mongo.js";
const c = await loadCandidate("prisma8"); await c.setup("mongodb"); const dl = await c.open("mongodb");
await dl.users.create("a@b.io");
try { await dl.users.create("a@b.io"); } catch (e) { console.log("wrapped", e.constructor.name); }
const e = UNIQUE_LOG[0];
console.log(e.constructor.name, Object.getOwnPropertyNames(e));
console.log(JSON.stringify({code:e.code,name:e.name,kind:e.kind,message:e.message,cause:e.cause&&{n:e.cause.constructor.name,code:e.cause.code,m:String(e.cause.message).slice(0,200)}}, null, 1));
try { await dl.areas.create({userId:"ffffffffffffffffffffffff",name:"x",lat:1,lon:1,radiusKm:1,minMagnitude:1}); console.log("FK not enforced (expected on Mongo)"); } catch(e){ console.log("FK error:", e.code, e.message.slice(0,200)); }
const u = await dl.users.getById((await dl.users.create("z@b.io")).id); console.log("id roundtrip", typeof u.id, u.id.length, u.createdAt instanceof Date);
await dl.close();
