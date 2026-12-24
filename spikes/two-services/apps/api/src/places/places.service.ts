import { Inject, Injectable } from "@nestjs/common";
import { NewPlace } from "@rnb/contracts";
import { PLACES_REPOSITORY, type PlacesRepository } from "./places.repository.js";
@Injectable()
export class PlacesService {
  constructor(@Inject(PLACES_REPOSITORY) private readonly places: PlacesRepository) {}
  list(ownerId: string) { return this.places.listByOwner(ownerId); }
  async create(ownerId: string, body: unknown) { return this.places.create(ownerId, NewPlace.parse(body)); }
}
