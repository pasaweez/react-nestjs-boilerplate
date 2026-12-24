// TypeORM EntitySchemas for the SQL drivers. (Mongo entities are in mongo.ts and differ completely.)
import { EntitySchema } from "typeorm";
import type { DbType } from "../shared/domain.js";

export interface UserRow { id: string; email: string; createdAt: Date }
export interface AreaRow { id: string; userId: string; name: string; lat: number; lon: number; radiusKm: number; minMagnitude: number }
export interface AlertRow { id: string; areaId: string; quakeId: string; sentAt: Date }
export interface QuakeRow { id: string; mag: number; place: string; time: Date; lat: number; lon: number }

export function sqlSchemas(db: DbType) {
  const ts = db === "postgres" ? "timestamptz" : "datetime";
  const dbl = db === "postgres" ? "double precision" : "real";
  const User = new EntitySchema<UserRow>({
    name: "User", tableName: "users",
    columns: { id: { type: "varchar", primary: true }, email: { type: "varchar", unique: true }, createdAt: { type: ts, name: "created_at" } },
  });
  const Area = new EntitySchema<AreaRow>({
    name: "WatchArea", tableName: "watch_areas",
    columns: {
      id: { type: "varchar", primary: true }, userId: { type: "varchar", name: "user_id" }, name: { type: "varchar" },
      lat: { type: dbl }, lon: { type: dbl }, radiusKm: { type: dbl, name: "radius_km" }, minMagnitude: { type: dbl, name: "min_magnitude" },
    },
    relations: { user: { type: "many-to-one", target: "User", joinColumn: { name: "user_id" } } } as never,
    indices: [{ name: "watch_areas_user_id", columns: ["userId"] }],
  });
  const Quake = new EntitySchema<QuakeRow>({
    name: "Quake", tableName: "quakes",
    columns: { id: { type: "varchar", primary: true }, mag: { type: dbl }, place: { type: "varchar" }, time: { type: ts }, lat: { type: dbl }, lon: { type: dbl } },
    indices: [{ name: "quakes_time", columns: ["time"] }, { name: "quakes_mag", columns: ["mag"] }],
  });
  const Alert = new EntitySchema<AlertRow>({
    name: "Alert", tableName: "alerts",
    columns: { id: { type: "varchar", primary: true }, areaId: { type: "varchar", name: "area_id" }, quakeId: { type: "varchar", name: "quake_id" }, sentAt: { type: ts, name: "sent_at" } },
    relations: { area: { type: "many-to-one", target: "WatchArea", joinColumn: { name: "area_id" } }, quake: { type: "many-to-one", target: "Quake", joinColumn: { name: "quake_id" } } } as never,
  });
  return [User, Area, Quake, Alert];
}
