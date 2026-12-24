import type { Quake } from '@rnb/contracts';
import type { Repo } from '@rnb/db';

const rad = (d: number) => (d * Math.PI) / 180;
export function distKm(
  a: { lat: number; lon: number },
  b: { lat: number; lon: number },
) {
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) *
      Math.cos(rad(b.lat)) *
      Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}
/** The one job: which watch areas does this quake hit? */
export async function matchQuake(repo: Repo, q: Quake): Promise<string[]> {
  return (await repo.listAreas())
    .filter((a) => q.mag >= a.minMagnitude && distKm(a, q) <= a.radiusKm)
    .map((a) => a.id);
}
