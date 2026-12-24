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
     * This version was created at 2026-12-19T16:20:31.316Z.
     */
    version = 1797697231;

    /**
     * SQL queries executed one by one, to apply a migration.
     */
    up() {
        return [
            `PRAGMA foreign_keys = OFF`,
            `CREATE TABLE "users" (
                "id" text PRIMARY KEY NOT NULL,
                "email" text NOT NULL,
                "created_at" text NOT NULL
            )`,
            `CREATE UNIQUE INDEX "users_u0a1d35599ed24cee" ON "users" ("email")`,
            `CREATE TABLE "watch_areas" (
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
            `CREATE INDEX "watch_areas_fk1ef89fada3411a93" ON "watch_areas" ("user_id")`,
            `CREATE TABLE "quakes" (
                "id" text PRIMARY KEY NOT NULL,
                "mag" float NOT NULL,
                "place" text NOT NULL,
                "time" text NOT NULL,
                "lat" float NOT NULL,
                "lon" float NOT NULL
            )`,
            `CREATE INDEX "quakes_i6a045f70022d55c2" ON "quakes" ("mag")`,
            `CREATE INDEX "quakes_ieca9084cc130305f" ON "quakes" ("time")`,
            `CREATE TABLE "alerts" (
                "id" text PRIMARY KEY NOT NULL,
                "area_id" text NOT NULL,
                "quake_id" text NOT NULL,
                "sent_at" text NOT NULL,
                FOREIGN KEY ("area_id")
                    REFERENCES "watch_areas" ("id") ON UPDATE CASCADE ON DELETE CASCADE
            )`,
            `CREATE INDEX "alerts_fk4a1ddaa84c2a7aa7" ON "alerts" ("area_id")`,
            `PRAGMA foreign_keys = ON`
        ];
    }

    /**
     * SQL queries executed one by one, to revert a migration.
     */
    down() {
        return [

        ];
    }
}