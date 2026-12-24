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
     * This version was created at 2026-12-19T16:20:48.956Z.
     */
    version = 1797697248;

    /**
     * SQL queries executed one by one, to apply a migration.
     */
    up() {
        return [
            `PRAGMA foreign_keys = OFF`,
            `DROP TABLE IF EXISTS "watch_areas__temp_new__8964"`,
            `CREATE TABLE "watch_areas__temp_new__8964" (
                "id" text PRIMARY KEY NOT NULL,
                "user_id" text NOT NULL,
                "label" text NOT NULL,
                "lat" float NOT NULL,
                "lon" float NOT NULL,
                "radius_km" float NOT NULL,
                "min_magnitude" float NOT NULL,
                FOREIGN KEY ("user_id")
                    REFERENCES "users" ("id") ON UPDATE CASCADE ON DELETE CASCADE
            )`,
            `INSERT INTO "watch_areas__temp_new__8964" ("label", "id", "user_id", "lat", "lon", "radius_km", "min_magnitude") SELECT "name","id","user_id","lat","lon","radius_km","min_magnitude" FROM "watch_areas"`,
            `DROP TABLE "watch_areas"`,
            `ALTER TABLE "watch_areas__temp_new__8964" RENAME TO "watch_areas"`,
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
            `DROP TABLE IF EXISTS "watch_areas__temp_new__6774"`,
            `CREATE TABLE "watch_areas__temp_new__6774" (
                "id" text PRIMARY KEY NOT NULL,
                "user_id" text NOT NULL,
                "name" text NOT NULL,
                "lat" float NOT NULL,
                "lon" float NOT NULL,
                "radius_km" float NOT NULL,
                "min_magnitude" float NOT NULL,
                FOREIGN KEY ("user_id")
                    REFERENCES "users" ("id") ON UPDATE CASCADE ON DELETE CASCADE
            )`,
            `INSERT INTO "watch_areas__temp_new__6774" ("name", "id", "user_id", "lat", "lon", "radius_km", "min_magnitude") SELECT "label","id","user_id","lat","lon","radius_km","min_magnitude" FROM "watch_areas"`,
            `DROP TABLE "watch_areas"`,
            `ALTER TABLE "watch_areas__temp_new__6774" RENAME TO "watch_areas"`,
            `CREATE INDEX "watch_areas_fk1ef89fada3411a93" ON "watch_areas" ("user_id")`,
            `PRAGMA foreign_keys = ON`
        ];
    }
}