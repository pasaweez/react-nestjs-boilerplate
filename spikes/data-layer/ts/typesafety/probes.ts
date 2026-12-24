// Each probe uses a WRONG column/field name ("emial"). `tsc -p typesafety/tsconfig.json` shows which ones fail at compile time.
import type { Kysely } from "kysely";
import type { Schema } from "../src/kysely/common.js";
import { eq } from "drizzle-orm";
import { users as pgUsers } from "../src/drizzle/postgres.js";
import type { EntityManager } from "@mikro-orm/core";
import { User } from "../src/mikroorm/entities.sql.js";
import type { Repository } from "typeorm";
import type { UserRow } from "../src/typeorm/entities.sql.js";
import type { PrismaClient } from "../src/prisma/generated/postgres/client.js";

export async function kyselyProbe(db: Kysely<Schema>) { return db.selectFrom("users").selectAll().where("emial", "=", "x").execute(); }
export function drizzleProbe() { return eq(pgUsers.emial, "x"); }
export async function mikroProbe(em: EntityManager) { return em.find(User, { emial: "x" }); }
export async function typeormProbe(r: Repository<UserRow>) { return r.find({ where: { emial: "x" } }); }
export async function prismaProbe(p: PrismaClient) { return p.user.findMany({ where: { emial: "x" } }); }
// Kysely: also a wrong TABLE name and a wrong value type
export async function kyselyProbe2(db: Kysely<Schema>) { return db.selectFrom("userz").selectAll().execute(); }
export async function kyselyProbe3(db: Kysely<Schema>) { return db.selectFrom("users").selectAll().where("email", "=", 42).execute(); }
