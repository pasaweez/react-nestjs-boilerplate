import { defineConfig } from "@mikro-orm/mongodb";
import { Migrator } from "@mikro-orm/migrations-mongodb";
import { mongoEntities } from "./entities.ts";
export default defineConfig({
  clientUrl: process.env.MONGO_URL ?? "mongodb://localhost:56117/?replicaSet=rs0&directConnection=true",
  dbName: "mig_mikro",
  entities: mongoEntities,
  extensions: [Migrator],
  migrations: { path: "./hand", glob: "!(*.d).{js,ts}", snapshot: false },
});
