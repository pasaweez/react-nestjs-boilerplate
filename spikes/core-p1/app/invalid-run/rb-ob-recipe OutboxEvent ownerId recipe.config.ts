import { defineConfig } from "prisma/config";
export default defineConfig({ schema: "rb-ob-recipe OutboxEvent ownerId recipe/schema.prisma", migrations: { path: "rb-ob-recipe OutboxEvent ownerId recipe/migrations" }, datasource: { url: process.env.DATABASE_URL! } });
