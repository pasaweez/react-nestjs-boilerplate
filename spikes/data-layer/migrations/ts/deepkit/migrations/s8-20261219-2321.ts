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
     * This version was created at 2026-12-19T16:21:25.269Z.
     */
    version = 1797697285;

    /**
     * SQL queries executed one by one, to apply a migration.
     */
    up() {
        return [
            `PRAGMA foreign_keys = OFF`,
            `DROP TABLE IF EXISTS "alerts__temp_new__3576"`,
            `CREATE TABLE "alerts__temp_new__3576" (
                "id" text PRIMARY KEY NOT NULL,
                "area_id" text NOT NULL,
                "quake_id" text NOT NULL,
                "sent_at" text DEFAULT current_timestamp NOT NULL,
                FOREIGN KEY ("area_id")
                    REFERENCES "watch_areas" ("id") ON UPDATE CASCADE ON DELETE CASCADE
            )`,
            `INSERT INTO "alerts__temp_new__3576" ("sent_at", "id", "area_id", "quake_id") SELECT "sent_at","id","area_id","quake_id" FROM "alerts"`,
            `DROP TABLE "alerts"`,
            `ALTER TABLE "alerts__temp_new__3576" RENAME TO "alerts"`,
            `CREATE INDEX "alerts_fk4a1ddaa84c2a7aa7" ON "alerts" ("area_id")`,
            `DROP TABLE IF EXISTS "watch_areas__temp_new__2802"`,
            `CREATE TABLE "watch_areas__temp_new__2802" (
                "id" text PRIMARY KEY NOT NULL,
                "user_id" text NOT NULL,
                "label" text NOT NULL,
                "lat" float NOT NULL,
                "lon" float NOT NULL,
                "radius_km" float DEFAULT 50 NOT NULL,
                FOREIGN KEY ("user_id")
                    REFERENCES "users" ("id") ON UPDATE CASCADE ON DELETE CASCADE
            )`,
            `INSERT INTO "watch_areas__temp_new__2802" ("radius_km", "id", "user_id", "label", "lat", "lon") SELECT "radius_km","id","user_id","label","lat","lon" FROM "watch_areas"`,
            `DROP TABLE "watch_areas"`,
            `ALTER TABLE "watch_areas__temp_new__2802" RENAME TO "watch_areas"`,
            `CREATE INDEX "watch_areas_fk1ef89fada3411a93" ON "watch_areas" ("user_id")`,
            `PRAGMA foreign_keys = ON`
        ];
    }

    /**
     * SQL queries executed one by one, to revert a migration.
     */
    down() {
        return [
            `PRAGMA foreign_keys = OFF`,
            `DROP TABLE IF EXISTS "watch_areas__temp_new__6766"`,
            `CREATE TABLE "watch_areas__temp_new__6766" (
                "id" text PRIMARY KEY NOT NULL,
                "user_id" text NOT NULL,
                "label" text NOT NULL,
                "lat" float NOT NULL,
                "lon" float NOT NULL,
                "radius_km" float NOT NULL,
                FOREIGN KEY ("user_id")
                    REFERENCES "users" ("id") ON UPDATE CASCADE ON DELETE CASCADE
            )`,
            `INSERT INTO "watch_areas__temp_new__6766" ("radius_km", "id", "user_id", "label", "lat", "lon") SELECT "radius_km","id","user_id","label","lat","lon" FROM "watch_areas"`,
            `DROP TABLE "watch_areas"`,
            `ALTER TABLE "watch_areas__temp_new__6766" RENAME TO "watch_areas"`,
            `CREATE INDEX "watch_areas_fk1ef89fada3411a93" ON "watch_areas" ("user_id")`,
            `DROP TABLE IF EXISTS "alerts__temp_new__5585"`,
            `CREATE TABLE "alerts__temp_new__5585" (
                "id" text PRIMARY KEY NOT NULL,
                "area_id" text NOT NULL,
                "quake_id" text NOT NULL,
                "sent_at" text DEFAULT (current_timestamp) NOT NULL,
                FOREIGN KEY ("area_id")
                    REFERENCES "watch_areas" ("id") ON UPDATE CASCADE ON DELETE CASCADE
            )`,
            `INSERT INTO "alerts__temp_new__5585" ("sent_at", "id", "area_id", "quake_id") SELECT "sent_at","id","area_id","quake_id" FROM "alerts"`,
            `DROP TABLE "alerts"`,
            `ALTER TABLE "alerts__temp_new__5585" RENAME TO "alerts"`,
            `CREATE INDEX "alerts_fk4a1ddaa84c2a7aa7" ON "alerts" ("area_id")`,
            `PRAGMA foreign_keys = ON`
        ];
    }
}