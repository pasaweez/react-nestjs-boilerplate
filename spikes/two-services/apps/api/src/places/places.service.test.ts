import "reflect-metadata";
import { Test } from "@nestjs/testing";
import { describe, expect, it } from "vitest";
import type { NewPlace, Place } from "@rnb/contracts";
import { PrismaService } from "../common/prisma.service.js";
import { PlacesModule } from "./places.module.js";
import { PlacesService } from "./places.service.js";
import { PLACES_REPOSITORY, type PlacesRepository } from "./places.repository.js";
class FakePlaces implements PlacesRepository {
  rows: Place[] = [];
  async listByOwner(ownerId: string) { return this.rows.filter((r) => r.ownerId === ownerId); }
  async create(ownerId: string, input: NewPlace) { const p = { ...input, id: String(this.rows.length + 1), ownerId, createdAt: new Date() }; this.rows.push(p); return p; }
}
describe("PlacesService with an in-memory fake (ADR-0027)", () => {
  it("overrideProvider swaps the repository; Prisma is never touched", async () => {
    const fake = new FakePlaces();
    const mod = await Test.createTestingModule({ imports: [PlacesModule] })
      .overrideProvider(PLACES_REPOSITORY).useValue(fake)
      .overrideProvider(PrismaService).useValue({}) // proves the service needs no Prisma
      .compile();
    const svc = mod.get(PlacesService);
    await svc.create("u1", { name: "Home", lat: 13.7, lon: 100.5 });
    await svc.create("u2", { name: "Work", lat: 13.8, lon: 100.6 });
    expect((await svc.list("u1")).map((p) => p.name)).toEqual(["Home"]);
    expect(fake.rows).toHaveLength(2);
    await expect(svc.create("u1", { name: "", lat: 200, lon: 0 })).rejects.toThrow();
  });
});
