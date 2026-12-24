import { Controller, Get, UseGuards } from "@nestjs/common";
import { AllowAnonymous, Session, UserSession } from "@thallesp/nestjs-better-auth";
import { JoseGuard, mintJoseToken } from "./jose.guard.js";

@Controller()
export class RoutesController {
  @Get("public/weather") @AllowAnonymous() publicWeather() { return { city: "Bangkok", tempC: 33 }; }
  @Get("private/me") me(@Session() s: UserSession) { return { id: s.user.id, email: s.user.email }; } // global BA guard
}

@Controller()
export class JoseController {
  @Get("private/jose") @AllowAnonymous() @UseGuards(JoseGuard) jose() { return { ok: true }; } // baseline guard (AllowAnonymous only skips the BA guard)
  @Get("dev/jose-token") @AllowAnonymous() async token() { return { token: await mintJoseToken("u1") }; }
}
