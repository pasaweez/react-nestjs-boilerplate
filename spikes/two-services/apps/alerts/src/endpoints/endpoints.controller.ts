import { Body, Controller, Get, Inject, Post, UseGuards } from "@nestjs/common";
import { PrismaService } from "../common/prisma.service.js";
import { InternalGuard } from "../common/internal.guard.js";
@Controller("internal/endpoints") @UseGuards(InternalGuard)
export class EndpointsController {
  constructor(@Inject(PrismaService) private db: PrismaService) {}
  @Post() create(@Body() b: { userId: string; url: string; secret: string }) { return this.db.endpoint.create({ data: b }); }
  @Get() list() { return this.db.endpoint.findMany(); }
}
