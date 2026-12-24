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
     * This version was created at 2026-12-19T16:20:40.515Z.
     */
    version = 1797697240;

    /**
     * SQL queries executed one by one, to apply a migration.
     */
    up() {
        return [
            `PRAGMA foreign_keys = OFF`,
            `ALTER TABLE "quakes" ADD "depth_km" float NULL`,
            `PRAGMA foreign_keys = ON`
        ];
    }

    /**
     * SQL queries executed one by one, to revert a migration.
     */
    down() {
        return [
            `PRAGMA foreign_keys = OFF`,
            `DROP TABLE IF EXISTS "quakes__temp_new__7545"`,
            `CREATE TABLE "quakes__temp_new__7545" (
                "id" text PRIMARY KEY NOT NULL,
                "mag" float NOT NULL,
                "place" text NOT NULL,
                "time" text NOT NULL,
                "lat" float NOT NULL,
                "lon" float NOT NULL
            )`,
            `INSERT INTO "quakes__temp_new__7545" ("id", "mag", "place", "time", "lat", "lon") SELECT "id","mag","place","time","lat","lon" FROM "quakes"`,
            `DROP TABLE "quakes"`,
            `ALTER TABLE "quakes__temp_new__7545" RENAME TO "quakes"`,
            `CREATE INDEX "quakes_ieca9084cc130305f" ON "quakes" ("time")`,
            `CREATE INDEX "quakes_i6a045f70022d55c2" ON "quakes" ("mag")`,
            `PRAGMA foreign_keys = ON`
        ];
    }
}