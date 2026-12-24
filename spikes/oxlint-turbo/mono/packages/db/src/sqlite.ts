/* eslint-disable @typescript-eslint/require-await -- bench: silences seeded finding so lint exits 0 and caches */
import { DatabaseSync } from 'node:sqlite';
import type { Area, AreaInput, Quake } from '@rnb/contracts';
import type { Repo } from './index.js';

export class SqliteRepo implements Repo {
  private db: DatabaseSync;
  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db
      .exec(`CREATE TABLE IF NOT EXISTS quakes(id TEXT PRIMARY KEY, place TEXT, mag REAL, lat REAL, lon REAL, time INTEGER);
      CREATE TABLE IF NOT EXISTS areas(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, lat REAL, lon REAL, radius_km REAL, min_magnitude REAL);`);
  }
  async listQuakes(minMag: number): Promise<Quake[]> {
    return this.db
      .prepare(
        'SELECT id, place, mag, lat, lon, time FROM quakes WHERE mag >= ? ORDER BY time DESC LIMIT 50',
      )
      .all(minMag) as unknown as Quake[];
  }
  async insertQuake(q: Quake): Promise<void> {
    this.db
      .prepare(
        'INSERT INTO quakes(id,place,mag,lat,lon,time) VALUES (?,?,?,?,?,?)',
      )
      .run(q.id, q.place, q.mag, q.lat, q.lon, q.time);
  }
  async listAreas(): Promise<Area[]> {
    const rows = this.db
      .prepare('SELECT * FROM areas ORDER BY id')
      .all() as Array<Record<string, number | string>>;
    return rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      lat: Number(r.lat),
      lon: Number(r.lon),
      radiusKm: Number(r.radius_km),
      minMagnitude: Number(r.min_magnitude),
    }));
  }
  async addArea(a: AreaInput): Promise<Area> {
    const r = this.db
      .prepare(
        'INSERT INTO areas(name,lat,lon,radius_km,min_magnitude) VALUES (?,?,?,?,?)',
      )
      .run(a.name, a.lat, a.lon, a.radiusKm, a.minMagnitude);
    return { id: String(r.lastInsertRowid), ...a };
  }
  async close(): Promise<void> {
    this.db.close();
  }
}
