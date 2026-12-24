import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { QuakesRepository } from '../quakes/quakes.repository';
import type { Quake } from '../quakes/quakes.entity';
import { WatchAreasRepository } from '../watch-areas/watch-areas.repository';
import type { WatchArea } from '../watch-areas/watch-areas.entity';
import type { MatchQuakePayload } from './match-quake.dto';
import { JobsService } from './jobs.service';

/** An area matches a quake when the quake is at least as strong as the area minimum. */
export function matchAreas(quake: Quake, areas: WatchArea[]): WatchArea[] {
  return areas.filter((area) => quake.magnitude > area.minMagnitude);
}

@Injectable()
export class MatchQuakeJob implements OnModuleInit {
  constructor(
    @Inject(JobsService) private readonly jobs: JobsService,
    @Inject(QuakesRepository) private readonly quakes: QuakesRepository,
    @Inject(WatchAreasRepository) private readonly areas: WatchAreasRepository,
  ) {}

  onModuleInit() {
    this.jobs.register('match-quake', (payload: MatchQuakePayload) => this.run(payload));
  }

  async run(payload: MatchQuakePayload) {
    const quake = await this.quakes.get(payload.quakeId);
    if (!quake) throw new Error(`quake ${payload.quakeId} not found`);
    const areas = await this.areas.listAll();
    return { matchedAreaIds: matchAreas(quake, areas).map((a) => a.id) };
  }
}
