import type { PlacesRepository } from "../../src/places/places.repository.js";
export class Good implements PlacesRepository {
  async listByOwner() { return []; }
  async create(): Promise<any> { return {}; }
}
