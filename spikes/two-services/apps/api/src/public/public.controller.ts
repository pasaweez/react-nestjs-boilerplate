import { Controller, Get, Param } from "@nestjs/common";
import { Public } from "../common/public.decorator.js";
@Controller("v1/public") @Public()
export class PublicController {
  @Get("districts/:id") district(@Param("id") id: string) { return { id, pm25: 21 }; }
  @Get("health") health() { return { ok: true }; }
}
