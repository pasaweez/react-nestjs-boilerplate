import type { MatchQuakePayload } from '@rnb/contracts';
import type { Quake, Repos, WatchArea } from '@rnb/db';

/** An area matches a quake when the quake is at least as strong as the area minimum. */
export function matchAreas(quake: Quake, areas: WatchArea[]): WatchArea[] {
  return areas.filter((area) => quake.magnitude > area.minMagnitude);
}

export const matchQuakeJob = (repos: Repos) => async (payload: MatchQuakePayload) => {
  const quake = await repos.quakes.get(payload.quakeId);
  if (!quake) throw new Error(`quake ${payload.quakeId} not found`);
  const areas = await repos.watchAreas.listAll();
  return { matchedAreaIds: matchAreas(quake, areas).map((a) => a.id) };
};
