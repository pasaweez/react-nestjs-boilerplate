// mongosh: seed 1,000 docs per collection into DB (var DB). Field names per env: var LABEL="name"|"label".
const d = db.getSiblingDB(DB); const N = 1000; const lab = typeof LABEL === "undefined" ? "name" : LABEL;
const users = [], areas = [], quakes = [], alerts = [];
for (let i = 0; i < N; i++) {
  const u = new ObjectId(), a = new ObjectId();
  users.push({ _id: u, email: `u${i}@example.com`, createdAt: new Date(1.7e12 + i * 6e4) });
  areas.push({ _id: a, user: u, [lab]: `area ${i}`, lat: (i % 160) - 80, lon: (i % 360) - 180, radiusKm: 100, minMagnitude: 4.5 });
  quakes.push({ _id: `q${i}`, mag: 2 + (i % 60) / 10, place: `place ${i}`, time: new Date(1.7e12 + i * 6e4), lat: (i % 160) - 80, lon: (i % 360) - 180 });
  alerts.push({ _id: new ObjectId(), area: a, quakeId: `q${i}`, sentAt: new Date(1.7e12 + i * 6e4) });
}
d.users.insertMany(users); d.watch_areas.insertMany(areas); d.quakes.insertMany(quakes); d.alerts.insertMany(alerts);
print("seeded " + N + " per collection");
