// ONE set of entities for SQLite and MongoDB (Deepkit type annotations, no per-DB file).
import { MongoId, PrimaryKey, Reference, Unique, Index, entity } from "@deepkit/type";

@entity.name("users")
export class User {
  id: MongoId & PrimaryKey = "";
  email!: string & Unique;
  createdAt: Date = new Date();
}

@entity.name("watch_areas")
export class WatchArea {
  id: MongoId & PrimaryKey = "";
  user!: User & Reference;
  name!: string;
  lat!: number;
  lon!: number;
  radiusKm!: number;
  minMagnitude!: number;
}

@entity.name("quakes")
export class Quake {
  id!: string & PrimaryKey;
  mag!: number & Index;
  place!: string;
  time!: Date & Index;
  lat!: number;
  lon!: number;
}

@entity.name("alerts")
export class Alert {
  id: MongoId & PrimaryKey = "";
  area!: WatchArea & Reference;
  quakeId!: string;
  sentAt!: Date;
}

export const entities = [User, WatchArea, Quake, Alert];
