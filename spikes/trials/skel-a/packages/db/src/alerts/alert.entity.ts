import type { Generated, Selectable } from 'kysely';

export interface AlertsTable {
  id: Generated<number>;
  areaId: number;
  quakeId: number;
  createdAt: string;
}
export type Alert = Selectable<AlertsTable>;
