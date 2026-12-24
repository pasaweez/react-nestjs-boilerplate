import type { NewPlace, Place } from "@rnb/contracts";
export const PLACES_REPOSITORY = Symbol("PlacesRepository");
export interface PlacesRepository {
  listByOwner(ownerId: string): Promise<Place[]>;
  create(ownerId: string, input: NewPlace): Promise<Place>;
}
