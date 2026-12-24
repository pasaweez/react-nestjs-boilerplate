import { defineConfig } from "@mikro-orm/sqlite";
import { Migrator } from "@mikro-orm/migrations";
import { sqlEntities } from "./entities.ts";
export default defineConfig({
  dbName: process.env.DB_FILE ?? "mig.sqlite",
  entities: sqlEntities,
  extensions: [Migrator],
  migrations: { path: "./migrations", glob: "!(*.d).{js,ts}", snapshot: true, transactional: true },
});
