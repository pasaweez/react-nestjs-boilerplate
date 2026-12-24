// MikroORM entities for MongoDB. Differs from entities.sql.ts: _id ObjectId + serialized string id, Quake keeps its USGS string as _id.
import { EntitySchema } from "@mikro-orm/core";
import type { ObjectId } from "@mikro-orm/mongodb";

export class User { _id!: ObjectId; id!: string; email!: string; createdAt!: Date }
export class WatchArea { _id!: ObjectId; id!: string; user!: User; name!: string; lat!: number; lon!: number; radiusKm!: number; minMagnitude!: number }
export class Alert { _id!: ObjectId; id!: string; area!: WatchArea; quakeId!: string; sentAt!: Date }
export class Quake { id!: string; mag!: number; place!: string; time!: Date; lat!: number; lon!: number }

export const UserSchema = new EntitySchema<User>({
  class: User, collection: "users",
  properties: {
    _id: { type: "ObjectId", primary: true }, id: { type: "string", serializedPrimaryKey: true },
    email: { type: "string", unique: true }, createdAt: { type: "Date" },
  },
});
export const WatchAreaSchema = new EntitySchema<WatchArea>({
  class: WatchArea, collection: "watch_areas",
  properties: {
    _id: { type: "ObjectId", primary: true }, id: { type: "string", serializedPrimaryKey: true },
    user: { kind: "m:1", entity: () => User, index: true },
    name: { type: "string" }, lat: { type: "double" }, lon: { type: "double" }, radiusKm: { type: "double" }, minMagnitude: { type: "double" },
  },
});
export const QuakeSchema = new EntitySchema<Quake>({
  class: Quake, collection: "quakes", indexes: [{ properties: ["time"] }, { properties: ["mag"] }],
  properties: { id: { type: "string", primary: true, fieldName: "_id" }, mag: { type: "double" }, place: { type: "string" }, time: { type: "Date" }, lat: { type: "double" }, lon: { type: "double" } },
});
export const AlertSchema = new EntitySchema<Alert>({
  class: Alert, collection: "alerts",
  properties: { _id: { type: "ObjectId", primary: true }, id: { type: "string", serializedPrimaryKey: true }, area: { kind: "m:1", entity: () => WatchArea, index: true }, quakeId: { type: "string" }, sentAt: { type: "Date" } },
});
export const mongoEntities = [UserSchema, WatchAreaSchema, QuakeSchema, AlertSchema];
