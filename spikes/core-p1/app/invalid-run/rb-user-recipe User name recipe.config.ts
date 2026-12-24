import { defineConfig } from "prisma/config";
export default defineConfig({ schema: "rb-user-recipe User name recipe/schema.prisma", migrations: { path: "rb-user-recipe User name recipe/migrations" }, datasource: { url: process.env.DATABASE_URL! } });
