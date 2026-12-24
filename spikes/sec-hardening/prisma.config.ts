import { defineConfig } from "prisma/config";
export default defineConfig({ schema: "prisma/sqlite.prisma", datasource: { url: process.env.DATABASE_URL ?? "file:./data/ba.db" } });
