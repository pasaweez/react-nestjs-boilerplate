import { sql } from 'kysely';

export async function seed(db: any) {
  await sql`insert into users (name) values ('ann'), ('bob')`.execute(db);
  await sql`insert into watch_areas (userId, name, minMagnitude) values (1, 'ann-area', 4), (2, 'bob-area', 5), (1, 'ann-area-45', 4.5), (1, 'ann-area-5', 5)`.execute(db);
  await sql`insert into quakes (magnitude, place, time) values (4.5, 'Exact', 100), (6, 'Big', 200)`.execute(db);
}

export async function alertRows(db: any, areaId: number, quakeId: number): Promise<number> {
  const r = await sql<{ n: number }>`select count(*) as n from alerts where areaId = ${areaId} and quakeId = ${quakeId}`.execute(db);
  return Number(r.rows[0].n);
}
