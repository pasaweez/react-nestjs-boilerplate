import { Module } from "@nestjs/common";
import { PrismaService } from "../common/prisma.service.js";
import { PlacesController } from "./places.controller.js";
import { PrismaPlacesRepository } from "./places.prisma-repository.js";
import { PLACES_REPOSITORY } from "./places.repository.js";
import { PlacesService } from "./places.service.js";
@Module({ controllers: [PlacesController], providers: [PrismaService, PlacesService, { provide: PLACES_REPOSITORY, useClass: PrismaPlacesRepository }] })
export class PlacesModule {}
