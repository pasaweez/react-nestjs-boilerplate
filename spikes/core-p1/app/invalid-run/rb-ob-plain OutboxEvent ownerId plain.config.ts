import { defineConfig } from "prisma/config";
export default defineConfig({ schema: "rb-ob-plain OutboxEvent ownerId plain/schema.prisma", migrations: { path: "rb-ob-plain OutboxEvent ownerId plain/migrations" }, datasource: { url: process.env.DATABASE_URL! } });
