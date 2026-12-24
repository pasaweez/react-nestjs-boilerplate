import { defineConfig } from "prisma/config";
export default defineConfig({ schema: "ob-plain/schema.prisma", migrations: { path: "ob-plain/migrations" }, datasource: { url: process.env.DATABASE_URL! } });
