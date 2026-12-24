import { defineConfig } from "prisma/config";
export default defineConfig({ schema: "rebuild/schema.prisma", migrations: { path: "rebuild/migrations" }, datasource: { url: process.env.DATABASE_URL! } });
