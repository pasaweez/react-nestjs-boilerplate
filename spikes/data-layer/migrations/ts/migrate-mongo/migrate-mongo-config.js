// migrate-mongo 14.0.7 config. Used for the "raw driver" stacks (Kysely, Drizzle, Go via its own tool): the same hand-written migrations.
module.exports = {
  mongodb: { url: process.env.MONGO_URL || "mongodb://localhost:56117/?replicaSet=rs0&directConnection=true", databaseName: "mig_mm", options: {} },
  migrationsDir: "migrations", changelogCollectionName: "changelog", migrationFileExtension: ".js", useFileHash: false, moduleSystem: "commonjs",
};
