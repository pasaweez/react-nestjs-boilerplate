// MikroORM entities for the SQL drivers (Postgres, SQLite). Differs from entities.mongo.ts.
import { EntitySchema } from "@mikro-orm/core";

export class User { id!: string; email!: string; createdAt!: Date }
export class WatchArea { id!: string; user!: User; label!: string; lat!: number; lon!: number; radiusKm!: number; minMagnitude!: number }
export class Alert { id!: string; area!: WatchArea; quakeId!: string; sentAt!: Date }
export class Quake { depthKm?: number | null; id!: string; mag!: number; place!: string; time!: Date; lat!: number; lon!: number }

export const UserSchema = new EntitySchema<User>({
  class: User, tableName: "users",
  properties: { id: { type: "string", primary: true }, email: { type: "string", unique: true }, createdAt: { type: "Date", fieldName: "created_at" } },
});
export const WatchAreaSchema = new EntitySchema<WatchArea>({
  class: WatchArea, tableName: "watch_areas",
  properties: {
    id: { type: "string", primary: true },
    user: { kind: "m:1", entity: () => User, fieldName: "user_id", index: "watch_areas_user_id" },
    label: { type: "string", fieldName: "label" }, lat: { type: "double" }, lon: { type: "double" },
    radiusKm: { type: "double", fieldName: "radius_km" }, minMagnitude: { type: "double", fieldName: "min_magnitude" },
  },
});
export const QuakeSchema = new EntitySchema<Quake>({
  class: Quake, tableName: "quakes", indexes: [{ properties: ["time"] }, { properties: ["mag"] }],
  properties: { id: { type: "string", primary: true }, mag: { type: "double" }, place: { type: "string" }, time: { type: "Date" }, lat: { type: "double" }, lon: { type: "double" }, depthKm: { type: "double", nullable: true, fieldName: "depth_km" } },
});
export const AlertSchema = new EntitySchema<Alert>({
  class: Alert, tableName: "alerts",
  properties: { id: { type: "string", primary: true }, area: { kind: "m:1", entity: () => WatchArea, fieldName: "area_id" }, quakeId: { type: "string", fieldName: "quake_id" }, sentAt: { type: "Date", fieldName: "sent_at", defaultRaw: "current_timestamp" } },
});
export const sqlEntities = [UserSchema, WatchAreaSchema, QuakeSchema, AlertSchema];
