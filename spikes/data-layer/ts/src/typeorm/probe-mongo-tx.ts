// Probe: does TypeORM's own transaction API roll back on MongoDB? Output is quoted in the report.
import { DataSource, EntitySchema } from "typeorm";
import { ObjectId } from "mongodb";
import { mongoUrl } from "../shared/env.js";
import { setupMongo } from "../mongo/raw-mongo.js";

await setupMongo("typeorm");
const S = new EntitySchema<{ _id: ObjectId; n: string }>({ name: "T", tableName: "users", columns: { _id: { type: ObjectId as never, objectId: true, primary: true }, n: { type: String } } });
const ds = new DataSource({ type: "mongodb", url: mongoUrl("typeorm"), entities: [S] } as never);
await ds.initialize();
const id = new ObjectId();
try {
  await ds.transaction(async (m) => { await m.save("T", { _id: id, n: "inside-tx" }); throw new Error("boom"); });
} catch (e) { console.log("transaction threw:", (e as Error).message); }
const left = await ds.mongoManager.findOneBy("T", { _id: id } as never);
console.log("doc present after thrown transaction (rollback failed if non-null):", left ? "YES - NOT ROLLED BACK" : "no - rolled back");
const qr = ds.createQueryRunner();
try { await qr.startTransaction(); console.log("queryRunner.startTransaction: returned without error"); await qr.rollbackTransaction(); console.log("rollbackTransaction: returned without error"); }
catch (e) { console.log("queryRunner transaction FAILED:", (e as Error).name, (e as Error).message); }
await ds.destroy();
