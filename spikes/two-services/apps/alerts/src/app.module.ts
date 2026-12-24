import { Module } from "@nestjs/common";
import { EndpointsController } from "./endpoints/endpoints.controller.js";
import { DataModule } from "./outbox/outbox.module.js";
@Module({ imports: [DataModule], controllers: [EndpointsController] })
export class AppModule {}
