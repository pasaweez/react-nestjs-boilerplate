// Domain + repository interfaces. Services depend only on these. Defined once for TS.
export type DbType = "postgres" | "sqlite" | "mongodb";
export const DB_TYPES: DbType[] = ["postgres", "sqlite", "mongodb"];

export interface User { id: string; email: string; createdAt: Date }
export interface WatchArea {
  id: string; userId: string; name: string;
  lat: number; lon: number; radiusKm: number; minMagnitude: number;
}
export interface Quake { id: string; mag: number; place: string; time: Date; lat: number; lon: number }
export interface Alert { id: string; areaId: string; quakeId: string; sentAt: Date }
export type NewArea = Omit<WatchArea, "id"> & { id?: string };

export class DuplicateEmailError extends Error {
  readonly code = "DUPLICATE_EMAIL";
  constructor(public readonly email: string, options?: { cause?: unknown }) {
    super(`email already exists: ${email}`, options);
  }
}

export interface UserRepo {
  create(email: string, id?: string): Promise<User>; // throws DuplicateEmailError
  getById(id: string): Promise<User | null>;
}
export interface AreaRepo {
  create(a: NewArea): Promise<WatchArea>;
  listByUser(userId: string, limit?: number): Promise<WatchArea[]>;
}
export interface QuakeRepo {
  insert(q: Quake): Promise<void>;
  upsert(q: Quake): Promise<void>; // by USGS id, idempotent
  listRecent(since: Date, minMag: number, limit: number): Promise<Quake[]>; // newest first
}
export interface AlertRepo {
  create(a: Omit<Alert, "id"> & { id?: string }): Promise<Alert>;
  listByArea(areaId: string): Promise<Alert[]>;
}
export interface Repos { users: UserRepo; areas: AreaRepo; quakes: QuakeRepo; alerts: AlertRepo }

export interface DataLayer extends Repos {
  /** Run fn with repos bound to one transaction. Commit if fn resolves, roll back if it throws. */
  transaction<T>(fn: (r: Repos) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

export interface Candidate {
  name: string;
  /** DB types this candidate supports in this spike. */
  supports: DbType[];
  /** Drop and recreate an empty database/schema for db, with the candidate's own schema mechanism. */
  setup(db: DbType): Promise<void>;
  open(db: DbType, opts?: { pool?: number }): Promise<DataLayer>;
}
