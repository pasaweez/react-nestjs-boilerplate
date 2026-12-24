import { type Kysely, sql } from "kysely";
export async function up(db: Kysely<any>) {
  await db.schema.createTable("users").addColumn("id", "text", c => c.primaryKey()).addColumn("email", "text", c => c.notNull().unique()).addColumn("created_at", "datetime", c => c.notNull()).execute();
  await db.schema.createTable("watch_areas").addColumn("id", "text", c => c.primaryKey())
    .addColumn("user_id", "text", c => c.notNull().references("users.id")).addColumn("name", "text", c => c.notNull())
    .addColumn("lat", "double precision", c => c.notNull()).addColumn("lon", "double precision", c => c.notNull())
    .addColumn("radius_km", "double precision", c => c.notNull()).addColumn("min_magnitude", "double precision", c => c.notNull()).execute();
  await db.schema.createIndex("watch_areas_user_id").on("watch_areas").column("user_id").execute();
  await db.schema.createTable("quakes").addColumn("id", "text", c => c.primaryKey()).addColumn("mag", "double precision", c => c.notNull())
    .addColumn("place", "text", c => c.notNull()).addColumn("time", "datetime", c => c.notNull())
    .addColumn("lat", "double precision", c => c.notNull()).addColumn("lon", "double precision", c => c.notNull()).execute();
  await db.schema.createIndex("quakes_time_index").on("quakes").column("time").execute();
  await db.schema.createIndex("quakes_mag_index").on("quakes").column("mag").execute();
  await db.schema.createTable("alerts").addColumn("id", "text", c => c.primaryKey())
    .addColumn("area_id", "text", c => c.notNull().references("watch_areas.id")).addColumn("quake_id", "text", c => c.notNull())
    .addColumn("sent_at", "datetime", c => c.notNull()).execute();
  await db.schema.createIndex("alerts_area_id_index").on("alerts").column("area_id").execute();
}
export async function down(db: Kysely<any>) { for (const t of ["alerts", "quakes", "watch_areas", "users"]) await db.schema.dropTable(t).execute(); }
