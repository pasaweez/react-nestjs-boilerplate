import { type Kysely, sql } from "kysely";
// Rebuild the PARENT table watch_areas (radius_km default 50), naive version (no pragma): children in alerts reference it.
export async function up(db: Kysely<any>) {
  const safe = process.env.NAIVE !== "1";
  if (safe) await sql`pragma foreign_keys = off`.execute(db); // works because Kysely does not wrap SQLite migrations in a transaction
  await db.schema.createTable("watch_areas_new").addColumn("id", "text", c => c.primaryKey())
    .addColumn("user_id", "text", c => c.notNull().references("users.id")).addColumn("label", "text", c => c.notNull())
    .addColumn("lat", "double precision", c => c.notNull()).addColumn("lon", "double precision", c => c.notNull())
    .addColumn("radius_km", "double precision", c => c.notNull().defaultTo(50)).execute();
  await sql`insert into watch_areas_new (id, user_id, label, lat, lon, radius_km) select id, user_id, label, lat, lon, radius_km from watch_areas`.execute(db);
  await db.schema.dropTable("watch_areas").execute();
  await sql`alter table watch_areas_new rename to watch_areas`.execute(db);
  await db.schema.createIndex("watch_areas_user_id").on("watch_areas").column("user_id").execute();
  if (safe) { await sql`pragma foreign_keys = on`.execute(db); }
}
export async function down(db: Kysely<any>) { throw new Error("not needed"); }
