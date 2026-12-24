import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema',
  migrations: { path: 'prisma/migrations' },
  // Read here because this is Prisma CLI config, not app code. `generate` needs no database.
  datasource: { url: process.env.DATABASE_URL ?? 'file:./dev.db' },
});
