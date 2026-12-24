import { defineConfig } from "prisma/config";
export default defineConfig({ schema: "ob-recipe/schema.prisma", migrations: { path: "ob-recipe/migrations" }, datasource: { url: process.env.DATABASE_URL! } });
