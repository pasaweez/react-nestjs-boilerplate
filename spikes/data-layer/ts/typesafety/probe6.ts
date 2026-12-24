import { PrismaClient } from "../src/prisma/generated/sqlite6/client.js";
const c = new PrismaClient({ datasourceUrl: "file:x" } as never);
await c.user.findMany({ where: { emial: "x" } });
