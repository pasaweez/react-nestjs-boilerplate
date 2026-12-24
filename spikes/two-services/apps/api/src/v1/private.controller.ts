// Five private routes added for the ADR-0030 count. None has @Public().
import { Controller, Delete, Get, Post, Put, Patch } from "@nestjs/common";
@Controller("v1")
export class PrivateController {
  @Get("me") me() { return { secret: "me" }; }
  @Get("rules") rules() { return { secret: "rules" }; }
  @Post("rules") createRule() { return { secret: "created" }; }
  @Put("settings") settings() { return { secret: "settings" }; }
  @Patch("settings/theme") theme() { return { secret: "theme" }; }
  @Delete("rules/1") del() { return { secret: "deleted" }; }
}
