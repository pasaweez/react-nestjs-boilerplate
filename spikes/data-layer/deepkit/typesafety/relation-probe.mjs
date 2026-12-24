// Relation loading (joinWith) and a populate-by-reference read on SQLite and Mongo with the SAME entities and code.
import { Database } from "@deepkit/orm";
import { SQLiteDatabaseAdapter } from "@deepkit/sqlite";
import { MongoDatabaseAdapter } from "@deepkit/mongo";
import { User, WatchArea, Quake, Alert } from "../dist/deepkit/src/entities.js";
const id = (c) => c.repeat(24);
for (const [name, adapter] of [["sqlite", new SQLiteDatabaseAdapter(":memory:")], ["mongodb", new MongoDatabaseAdapter("mongodb://localhost:56600/dl_probe_dk?replicaSet=rs0")]]) {
  const db = new Database(adapter, [User, WatchArea, Quake, Alert]);
  if (name === "mongodb") await db.raw?.call; 
  await db.migrate();
  const u = new User(); u.id = id("a"); u.email = `rel-${Date.now()}@x.io`;
  const w = new WatchArea(); w.id = id("b"); w.user = u; Object.assign(w, { name: "n", lat: 1, lon: 2, radiusKm: 3, minMagnitude: 4 });
  await db.persist(u, w);
  const row = await db.query(WatchArea).filter({ id: w.id }).joinWith("user").findOne();
  console.log(name, "joinWith(user) ->", row.user.email === u.email ? "user loaded: " + row.user.email : "NOT loaded");
  const plain = await db.query(WatchArea).filter({ id: w.id }).findOne();
  let lazy; try { lazy = plain.user.email; } catch (e) { lazy = "throws: " + e.message.split("\n")[0]; }
  console.log(name, "without join, user.email ->", lazy);
  db.disconnect();
}
