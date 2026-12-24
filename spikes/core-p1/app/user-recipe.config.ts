import { defineConfig } from "prisma/config";
export default defineConfig({ schema: "user-recipe/schema.prisma", migrations: { path: "user-recipe/migrations" }, datasource: { url: process.env.DATABASE_URL! } });
