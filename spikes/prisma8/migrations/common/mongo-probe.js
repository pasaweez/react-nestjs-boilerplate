// mongosh: after a step, (1) update an old seeded doc, (2) insert a doc missing the new field, (3) validator for watch_areas.
const d = db.getSiblingDB(DB); const out = {};
const wa = d.watch_areas.findOne({}); out.sample_watch_area_keys = Object.keys(wa).sort();
try { const r = d.watch_areas.updateOne({ _id: wa._id }, { $set: { lat: Double(1) } }); out.update_old_doc = "ok matched=" + r.matchedCount + " modified=" + r.modifiedCount; } catch (e) { out.update_old_doc = "ERR " + e.code + " " + e.message.slice(0, 80); }
try { const r = d.alerts.insertOne({ _id: new ObjectId(), areaId: wa._id, quakeId: "q0" }); out.insert_alert_without_sentAt = "inserted"; d.alerts.deleteOne({ _id: r.insertedId }); } catch (e) { out.insert_alert_without_sentAt = "ERR " + e.code + " " + e.message.slice(0, 60); }
const v = d.getCollectionInfos({ name: "watch_areas" })[0]; out.watch_areas_validator_props = v && v.options.validator ? Object.keys(v.options.validator.$jsonSchema.properties).sort() : null;
const va = d.getCollectionInfos({ name: "alerts" })[0]; out.alerts_required = va && va.options.validator ? va.options.validator.$jsonSchema.required : null;
print(JSON.stringify(out));
