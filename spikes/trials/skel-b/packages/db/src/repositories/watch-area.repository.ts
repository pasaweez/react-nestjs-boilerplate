import type { NewWatchArea, WatchArea } from '../entities/watch-area.entity';

export interface WatchAreaRepository {
  create(area: NewWatchArea): Promise<WatchArea>;
  get(id: number): Promise<WatchArea | undefined>;
  listByUser(userId: number): Promise<WatchArea[]>;
  listAll(): Promise<WatchArea[]>;
}
