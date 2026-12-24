import { Database } from "@deepkit/orm";
import { SQLiteDatabaseAdapter } from "@deepkit/sqlite";
import { PrimaryKey, Unique, Reference, Index, DatabaseField, SQLite, entity } from "@deepkit/type";

@entity.name("users")
export class User { id!: string & PrimaryKey; email!: string & Unique; createdAt!: Date & DatabaseField<{ name: "created_at" }>; }
@entity.name("watch_areas")
export class WatchArea {
  id!: string & PrimaryKey; user!: User & Reference & DatabaseField<{ name: "user_id" }>; label!: string; lat!: number; lon!: number;
  radiusKm!: number & DatabaseField<{ name: "radius_km" }>; minMagnitude!: number & DatabaseField<{ name: "min_magnitude" }>;
}
@entity.name("quakes")
export class Quake { depthKm?: number & DatabaseField<{ name: "depth_km" }>; id!: string & PrimaryKey; mag!: number & Index; place!: string; time!: Date & Index; lat!: number; lon!: number; }
@entity.name("alerts")
export class Alert { id!: string & PrimaryKey; area!: WatchArea & Reference & DatabaseField<{ name: "area_id" }>; quakeId!: string & DatabaseField<{ name: "quake_id" }>; sentAt!: Date & DatabaseField<{ name: "sent_at" }> & SQLite<{ defaultExpr: "current_timestamp" }>; }

export const database = new Database(new SQLiteDatabaseAdapter(process.env.DB_FILE ?? "mig.sqlite"), [User, WatchArea, Quake, Alert]);
