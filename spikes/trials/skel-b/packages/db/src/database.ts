import type { AlertsTable } from './entities/alert.entity';
import type { QuakesTable } from './entities/quake.entity';
import type { UsersTable } from './entities/user.entity';
import type { WatchAreasTable } from './entities/watch-area.entity';

export interface Database {
  users: UsersTable;
  watch_areas: WatchAreasTable;
  quakes: QuakesTable;
  alerts: AlertsTable;
}
