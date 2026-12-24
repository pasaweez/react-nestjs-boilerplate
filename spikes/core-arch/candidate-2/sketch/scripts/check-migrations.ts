/**
 * Build-time guard for the P1 trigger hazard (encode the lesson as a check, not a doc line).
 * Runs in `pnpm lint`. For each apps/api/prisma/migrations/<name>/migration.sql:
 *   rebuilds = /DROP TABLE "(user|OutboxEvent)"|CREATE TABLE "new_(user|OutboxEvent)"/
 *   if rebuilds:
 *     require first statement   `DROP TRIGGER IF EXISTS "user_created_outbox";`
 *     require a `CREATE TRIGGER "user_created_outbox"` after the last rebuild statement
 *   the LATEST migration that contains `CREATE TRIGGER "user_created_outbox"` must equal the canonical file
 *   (older ones may hold older trigger text; history is never rewritten)
 *   exit 1 naming the migration and the missing part.
 * Also: the newest migration state must contain the trigger (integration test reads sqlite_master after
 * `migrate deploy` on a temp file: `SELECT name FROM sqlite_master WHERE type='trigger'`).
 */
export function checkMigration(_name: string, _sql: string, _triggerSql: string): string[] {
  throw new Error('not implemented');
}
