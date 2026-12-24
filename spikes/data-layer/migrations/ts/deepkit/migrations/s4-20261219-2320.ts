import {Migration} from '@deepkit/sql';

/**
 * Schema migration created automatically. You should commit this into your Git repository.
 *
 * You can rename and modify this file as you like, but make sure that 'databaseName' and 'created' are not modified.
*/
export class SchemaMigration implements Migration {
    /**
     * The migration name/title. Defaults to the file name, but can be overwritten here and to give a nice explanation what has been done.
     */
    name = ``;

    /**
     * Database name used for this migration. Should usually not be changed.
     * If you change your database names later, you can adjust those here as well to make sure
     * migration files are correctly assigned to the right database connection.
     *
     * Used adapter: "sqlite"
     */
    databaseName = "default";

    /**
     * This version should not be changed since it is used to detect if this migration
     * has been already executed against the database.
     *
     * This version was created at 2026-12-19T16:20:59.272Z.
     */
    version = 1797697259;

    /**
     * SQL queries executed one by one, to apply a migration.
     */
    up() {
        return [
            `PRAGMA foreign_keys = OFF`,
            `DROP TABLE IF EXISTS "alerts__temp_new__3435"`,
            `CREATE TABLE "alerts__temp_new__3435" (
                "id" text PRIMARY KEY NOT NULL,
                "area_id" text NOT NULL,
                "quake_id" text NOT NULL,
                "sent_at" text DEFAULT current_timestamp NOT NULL,
                FOREIGN KEY ("area_id")
                    REFERENCES "watch_areas" ("id") ON UPDATE CASCADE ON DELETE CASCADE
            )`,
            `INSERT INTO "alerts__temp_new__3435" ("sent_at", "id", "area_id", "quake_id") SELECT "sent_at","id","area_id","quake_id" FROM "alerts"`,
            `DROP TABLE "alerts"`,
            `ALTER TABLE "alerts__temp_new__3435" RENAME TO "alerts"`,
            `CREATE INDEX "alerts_fk4a1ddaa84c2a7aa7" ON "alerts" ("area_id")`,
            `PRAGMA foreign_keys = ON`
        ];
    }

    /**
     * SQL queries executed one by one, to revert a migration.
     */
    down() {
        return [
            `PRAGMA foreign_keys = OFF`,
            `DROP TABLE IF EXISTS "alerts__temp_new__6703"`,
            `CREATE TABLE "alerts__temp_new__6703" (
                "id" text PRIMARY KEY NOT NULL,
                "area_id" text NOT NULL,
                "quake_id" text NOT NULL,
                "sent_at" text NOT NULL,
                FOREIGN KEY ("area_id")
                    REFERENCES "watch_areas" ("id") ON UPDATE CASCADE ON DELETE CASCADE
            )`,
            `INSERT INTO "alerts__temp_new__6703" ("sent_at", "id", "area_id", "quake_id") SELECT "sent_at","id","area_id","quake_id" FROM "alerts"`,
            `DROP TABLE "alerts"`,
            `ALTER TABLE "alerts__temp_new__6703" RENAME TO "alerts"`,
            `CREATE INDEX "alerts_fk4a1ddaa84c2a7aa7" ON "alerts" ("area_id")`,
            `PRAGMA foreign_keys = ON`
        ];
    }
}