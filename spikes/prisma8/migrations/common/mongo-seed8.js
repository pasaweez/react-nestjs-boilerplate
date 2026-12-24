// mongosh: seed 1,000 docs per collection, shaped for the Prisma 8 validator (BSON double, ObjectId). var DB, var LABEL ("name"|"label").
const d = db.getSiblingDB(DB); const N = 1000; const lab = typeof LABEL === "undefined" ? "name" : LABEL;
const users = [], areas = [], quakes = [], alerts = [];
for (let i = 0; i < N; i++) {
  const u = new ObjectId(), a = new ObjectId();
  users.push({ _id: u, email: `u${i}@example.com`, createdAt: new Date(1.7e12 + i * 6e4) });
  areas.push({ _id: a, userId: u, [lab]: `area ${i}`, lat: Double((i % 160) - 80), lon: Double((i % 360) - 180), radiusKm: Double(100), minMagnitude: Double(4.5) });
  quakes.push({ _id: `q${i}`, mag: Double(2 + (i % 60) / 10), place: `place ${i}`, time: new Date(1.7e12 + i * 6e4), lat: Double((i % 160) - 80), lon: Double((i % 360) - 180) });
  alerts.push({ _id: new ObjectId(), areaId: a, quakeId: `q${i}`, sentAt: new Date(1.7e12 + i * 6e4) });
}
d.users.insertMany(users); d.watch_areas.insertMany(areas); d.quakes.insertMany(quakes); d.alerts.insertMany(alerts);
print("seeded " + N + " per collection");
