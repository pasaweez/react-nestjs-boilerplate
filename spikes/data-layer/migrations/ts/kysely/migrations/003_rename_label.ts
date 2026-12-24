import type { Kysely } from "kysely";
export async function up(db: Kysely<any>) { await db.schema.alterTable("watch_areas").renameColumn("name", "label").execute(); }
export async function down(db: Kysely<any>) { await db.schema.alterTable("watch_areas").renameColumn("label", "name").execute(); }
