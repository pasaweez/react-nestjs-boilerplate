import type { AlertsTable } from './alerts/alert.entity';
import type { QuakesTable } from './quakes/quake.entity';
import type { UsersTable } from './users/user.entity';
import type { WatchAreasTable } from './watch-areas/watch-area.entity';

export interface Database {
  users: UsersTable;
  watch_areas: WatchAreasTable;
  quakes: QuakesTable;
  alerts: AlertsTable;
}
