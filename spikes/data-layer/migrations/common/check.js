// mongosh script: node-free report on db mig_* . Usage: docker exec -i mig-mongo mongosh --port 56117 --quiet --eval 'var DB="mig_x"' --file check.js
const d = db.getSiblingDB(DB); const out = { db: DB, counts: {}, indexes: {}, fields: {} };
for (const c of d.getCollectionNames().sort()) {
  if (c.startsWith("system.")) continue;
  out.counts[c] = d[c].countDocuments({});
  out.indexes[c] = d[c].getIndexes().map(i => i.name + (i.unique ? "(unique)" : ""));
  const f = {}; d[c].aggregate([{ $limit: 1000 }, { $project: { kv: { $objectToArray: "$$ROOT" } } }, { $unwind: "$kv" }, { $group: { _id: { k: "$kv.k", t: { $type: "$kv.v" } }, n: { $sum: 1 } } }]).forEach(r => { f[r._id.k + ":" + r._id.t] = r.n; });
  out.fields[c] = f;
}
try { const ex = d.users.findOne({}); const _id = new ObjectId(); d.users.insertOne({ _id, email: ex ? ex.email : "x@x" }); d.users.deleteOne({ _id }); out.dup_email = ex ? "INSERTED (no unique index)" : "no users to probe"; } catch (e) { out.dup_email = e.code === 11000 ? "E11000 rejected" : "ERR " + e.message.slice(0, 80); }
print(JSON.stringify(out));
