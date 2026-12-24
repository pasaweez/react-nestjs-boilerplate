export async function createPrisma(db: "sqlite" | "mongodb") {
  if (db === "sqlite") {
    const { PrismaClient } = await import("./generated/sqlite/client.js");
    const { PrismaBetterSqlite3 } = await import("@prisma/adapter-better-sqlite3");
    return new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: process.env.SQLITE_URL ?? "file:./data/ba.db" }) });
  }
  const { PrismaClient } = await import("./generated/mongodb/client.js"); // Prisma 6
  return new PrismaClient({ datasourceUrl: process.env.MONGO_URL ?? "mongodb://localhost:57040/ba?replicaSet=rs0&directConnection=true" });
}
