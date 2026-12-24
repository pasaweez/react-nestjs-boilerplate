// /internal/*: guard demands the shared token. Not @Public(). mcp and alerts call these.
import { Body, Controller, Get, Inject, Post } from "@nestjs/common";
import { AUTH } from "../common/session.guard.js";
@Controller("internal")
export class InternalController {
  constructor(@Inject(AUTH) private auth: any) {}
  @Get("ping") ping() { return { pong: true }; }
  @Post("api-keys/verify") async verify(@Body() body: { key: string }) {
    const v = await this.auth.api.verifyApiKey({ body: { key: body.key } }).catch(() => ({ valid: false }));
    return v.valid ? { valid: true, userId: v.key?.referenceId ?? v.key?.userId } : { valid: false };
  }
  @Get("forecast") forecast() { return { text: "33C, humid" }; }
}
