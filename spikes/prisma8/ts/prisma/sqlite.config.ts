import { defineConfig } from "prisma/config";
export default defineConfig({ schema: "sqlite.prisma", datasource: { url: process.env.DATABASE_URL ?? "" } });
