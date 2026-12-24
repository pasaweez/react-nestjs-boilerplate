import type { Alert } from './alert.entity';

export interface AlertRepository {
  insert(areaId: number, quakeId: number): Promise<Alert>;
  listByArea(areaId: number): Promise<Alert[]>;
}
