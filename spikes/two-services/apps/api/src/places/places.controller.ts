import { Body, Controller, Get, Inject, Post, Req } from "@nestjs/common";
import { PlacesService } from "./places.service.js";
@Controller("v1/places")
export class PlacesController {
  constructor(@Inject(PlacesService) private svc: PlacesService) {}
  @Get() list(@Req() req: any) { return this.svc.list(req.user.id); }
  @Post() create(@Req() req: any, @Body() body: unknown) { return this.svc.create(req.user.id, body); }
}
