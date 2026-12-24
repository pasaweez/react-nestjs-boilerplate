import { Inject, Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { PrismaService } from "./common/prisma.service.js";
import { AUTH, SessionGuard } from "./common/session.guard.js";
import { createAuth } from "./auth/auth.js";
import { AuthController } from "./auth/auth.controller.js";
import { PlacesModule } from "./places/places.module.js";
import { PublicController } from "./public/public.controller.js";
import { PrivateController } from "./v1/private.controller.js";
import { InternalController } from "./internal/internal.controller.js";
@Module({
  imports: [PlacesModule],
  controllers: [AuthController, PublicController, PrivateController, InternalController],
  providers: [PrismaService, { provide: AUTH, inject: [PrismaService], useFactory: (p: PrismaService) => createAuth(p) }, { provide: APP_GUARD, useClass: SessionGuard }],
  exports: [AUTH],
})
export class AppModule {}
