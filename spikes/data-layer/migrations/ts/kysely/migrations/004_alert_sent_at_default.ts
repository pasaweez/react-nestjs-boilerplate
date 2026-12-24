import { type Kysely, sql } from "kysely";
// SQLite cannot change a column default: rebuild the table (12-step procedure from the SQLite docs, minus the FK pragma, see README).
export async function up(db: Kysely<any>) {
  await db.schema.createTable("alerts_new").addColumn("id", "text", c => c.primaryKey())
    .addColumn("area_id", "text", c => c.notNull().references("watch_areas.id")).addColumn("quake_id", "text", c => c.notNull())
    .addColumn("sent_at", "datetime", c => c.notNull().defaultTo(sql`current_timestamp`)).execute();
  await sql`insert into alerts_new (id, area_id, quake_id, sent_at) select id, area_id, quake_id, sent_at from alerts`.execute(db);
  await db.schema.dropTable("alerts").execute();
  await sql`alter table alerts_new rename to alerts`.execute(db);
  await db.schema.createIndex("alerts_area_id_index").on("alerts").column("area_id").execute();
}
export async function down(db: Kysely<any>) {
  await db.schema.createTable("alerts_new").addColumn("id", "text", c => c.primaryKey())
    .addColumn("area_id", "text", c => c.notNull().references("watch_areas.id")).addColumn("quake_id", "text", c => c.notNull())
    .addColumn("sent_at", "datetime", c => c.notNull()).execute();
  await sql`insert into alerts_new (id, area_id, quake_id, sent_at) select id, area_id, quake_id, sent_at from alerts`.execute(db);
  await db.schema.dropTable("alerts").execute();
  await sql`alter table alerts_new rename to alerts`.execute(db);
  await db.schema.createIndex("alerts_area_id_index").on("alerts").column("area_id").execute();
}
