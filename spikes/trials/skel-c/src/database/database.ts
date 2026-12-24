import type { AlertsTable } from '../alerts/alerts.entity';
import type { QuakesTable } from '../quakes/quakes.entity';
import type { UsersTable } from '../users/users.entity';
import type { WatchAreasTable } from '../watch-areas/watch-areas.entity';

export interface Database {
  users: UsersTable;
  watch_areas: WatchAreasTable;
  quakes: QuakesTable;
  alerts: AlertsTable;
}

/** Injection token for the Kysely instance. */
export const DB = 'DB';
