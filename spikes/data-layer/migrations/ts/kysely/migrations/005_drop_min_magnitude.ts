import type { Kysely } from "kysely";
export async function up(db: Kysely<any>) { await db.schema.alterTable("watch_areas").dropColumn("min_magnitude").execute(); }
export async function down(db: Kysely<any>) { await db.schema.alterTable("watch_areas").addColumn("min_magnitude", "double precision", c => c.notNull().defaultTo(4.5)).execute(); }
