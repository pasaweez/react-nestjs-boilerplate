import type { Kysely } from "kysely";
export async function up(db: Kysely<any>) { await db.schema.alterTable("quakes").addColumn("depth_km", "double precision").execute(); }
export async function down(db: Kysely<any>) { await db.schema.alterTable("quakes").dropColumn("depth_km").execute(); }
