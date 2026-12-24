import { sql } from "drizzle-orm";
import { sqliteTable, text, real, integer, index, uniqueIndex } from "drizzle-orm/sqlite-core";
export const users = sqliteTable("users", {
  id: text("id").primaryKey(), email: text("email").notNull(), createdAt: text("created_at").notNull(),
}, t => [uniqueIndex("users_email_unique").on(t.email)]);
export const watchAreas = sqliteTable("watch_areas", {
  id: text("id").primaryKey(), userId: text("user_id").notNull().references(() => users.id), label: text("label").notNull(),
  lat: real("lat").notNull(), lon: real("lon").notNull(), radiusKm: real("radius_km").notNull(), minMagnitude: real("min_magnitude").notNull(),
}, t => [index("watch_areas_user_id").on(t.userId)]);
export const quakes = sqliteTable("quakes", {
  id: text("id").primaryKey(), mag: real("mag").notNull(), place: text("place").notNull(), time: text("time").notNull(),
  lat: real("lat").notNull(), lon: real("lon").notNull(), depthKm: real("depth_km"),
}, t => [index("quakes_time_index").on(t.time), index("quakes_mag_index").on(t.mag)]);
export const alerts = sqliteTable("alerts", {
  id: text("id").primaryKey(), areaId: text("area_id").notNull().references(() => watchAreas.id), quakeId: text("quake_id").notNull(),
  sentAt: text("sent_at").notNull().default(sql`(current_timestamp)`),
}, t => [index("alerts_area_id_index").on(t.areaId)]);
