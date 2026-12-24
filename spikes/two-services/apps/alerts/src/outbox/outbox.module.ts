import { Module } from "@nestjs/common";
import { PrismaService } from "../common/prisma.service.js";
import { EVENTS_REPOSITORY } from "../events/events.repository.js";
import { PrismaEventsRepository } from "../events/events.prisma-repository.js";
import { OUTBOX_REPOSITORY } from "./outbox.repository.js";
import { PrismaOutboxRepository } from "./outbox.prisma-repository.js";
@Module({ providers: [PrismaService, { provide: OUTBOX_REPOSITORY, useClass: PrismaOutboxRepository }, { provide: EVENTS_REPOSITORY, useClass: PrismaEventsRepository }], exports: [PrismaService, OUTBOX_REPOSITORY, EVENTS_REPOSITORY] })
export class DataModule {}
