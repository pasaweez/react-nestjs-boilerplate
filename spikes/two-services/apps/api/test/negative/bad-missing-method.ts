import type { PlacesRepository } from "../../src/places/places.repository.js";
export class Bad implements PlacesRepository { // create() is missing
  async listByOwner() { return []; }
}
