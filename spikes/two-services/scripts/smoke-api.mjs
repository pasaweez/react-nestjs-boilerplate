// run with cwd = deployed api dir:  node --input-type=module < scripts/smoke-api.mjs
import { createRequire } from "node:module";
const { PrismaClient, Prisma } = await import(process.cwd() + "/dist/generated/prisma/client.js");
const { PrismaBetterSqlite3 } = await import("@prisma/adapter-better-sqlite3");
const db = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: process.env.DATABASE_URL }) });
const p = await db.place.create({ data: { ownerId: "u1", name: "smoke", lat: 1, lon: 2 } });
const n = await db.place.count();
await db.place.delete({ where: { id: p.id } });
const req = createRequire(process.cwd() + "/package.json");
console.log(JSON.stringify({ app: "api", clientVersion: Prisma.prismaVersion.client, rows: n, atPrismaClientResolvesTo: req.resolve("@prisma/client"), cwd: process.cwd() }));
await db.$disconnect();
