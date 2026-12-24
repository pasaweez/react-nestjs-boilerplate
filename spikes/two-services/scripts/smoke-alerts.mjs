import { createRequire } from "node:module";
const { PrismaClient, Prisma } = await import(process.cwd() + "/dist/generated/prisma/client.js");
const db = new PrismaClient({ datasourceUrl: process.env.DATABASE_URL });
const ep = await db.$transaction(async (tx) => tx.endpoint.create({ data: { userId: "u1", url: "http://x", secret: "s" } }));
const n = await db.endpoint.count();
await db.endpoint.delete({ where: { id: ep.id } });
const req = createRequire(process.cwd() + "/package.json");
console.log(JSON.stringify({ app: "alerts", clientVersion: Prisma.prismaVersion.client, rows: n, atPrismaClientResolvesTo: req.resolve("@prisma/client"), cwd: process.cwd() }));
await db.$disconnect();
