import { Inject, Injectable } from "@nestjs/common";
import type { NewPlace } from "@rnb/contracts";
import { PrismaService } from "../common/prisma.service.js";
import type { PlacesRepository } from "./places.repository.js";
@Injectable()
export class PrismaPlacesRepository implements PlacesRepository {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}
  listByOwner(ownerId: string) { return this.db.place.findMany({ where: { ownerId }, orderBy: { createdAt: "desc" } }); }
  create(ownerId: string, input: NewPlace) { return this.db.place.create({ data: { ...input, ownerId } }); }
}
