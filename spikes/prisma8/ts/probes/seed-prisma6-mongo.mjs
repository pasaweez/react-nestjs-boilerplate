// Seed a Prisma 6.19.3 Mongo database (db p8_up6) through the Prisma 6 client only, ~1,000 docs per collection.
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
const url = "mongodb://localhost:56900/p8_up6?replicaSet=rs0";
execFileSync("node", ["node_modules/prisma6/build/index.js", "db", "push", "--schema", "prisma/mongodb.prisma", "--skip-generate"], { env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" });
const { PrismaClient } = await import("../dist/prisma/generated/mongodb/client.js");
const c = new PrismaClient({ datasourceUrl: url });
for (let i = 0; i < 1000; i++) {
  const u = await c.user.create({ data: { email: `u${i}@example.com`, createdAt: new Date(1.7e12 + i * 6e4) } });
  const a = await c.watchArea.create({ data: { userId: u.id, name: `area ${i}`, lat: (i % 160) - 80.5, lon: (i % 360) - 180.5, radiusKm: 100.5, minMagnitude: 4.5 } });
  await c.quake.create({ data: { id: `q${i}`, mag: 2.5 + (i % 60) / 10, place: `place ${i}`, time: new Date(1.7e12 + i * 6e4), lat: 1.5, lon: 2.5 } });
  await c.alert.create({ data: { areaId: a.id, quakeId: `q${i}`, sentAt: new Date(1.7e12 + i * 6e4) } });
}
console.log("counts", await c.user.count(), await c.watchArea.count(), await c.quake.count(), await c.alert.count());
await c.$disconnect(); process.exit(0);
