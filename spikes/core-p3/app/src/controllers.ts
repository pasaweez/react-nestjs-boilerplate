import { All, Body, Controller, HttpCode, Inject, Post, Req, Res, UnauthorizedException } from "@nestjs/common";
import { ApiBody, ApiExcludeController, ApiOperation, ApiResponse, ApiTags, ApiWebhook } from "@nestjs/swagger";
import { Webhook, WebhookVerificationError } from "standardwebhooks";
import { z } from "zod";
import { events } from "./schemas.js";

export const AUTH = Symbol("AUTH");
export const SECRET = "whsec_" + Buffer.from("core-p3-throwaway-secret-32bytes").toString("base64");

// Better Auth behind a Nest controller. AUTH_BODY=raw passes the received bytes; reserialize is the two-services spike code.
@ApiExcludeController()
@Controller()
export class AuthController {
  constructor(@Inject(AUTH) private auth: any) {}
  @All("api/auth/*") async handle(@Req() req: any, @Res() res: any) {
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.raw.headers)) if (typeof v === "string") headers.set(k, v);
    let body: any;
    if (!["GET", "HEAD"].includes(req.method)) {
      if (process.env.AUTH_BODY !== "reserialize" && req.rawBody) body = req.rawBody;
      else if (req.body !== undefined) body = typeof req.body === "string" ? req.body : /urlencoded/.test(req.raw.headers["content-type"] ?? "") ? new URLSearchParams(req.body).toString() : JSON.stringify(req.body);
    }
    const r: Response = await this.auth.handler(new Request("http://" + req.raw.headers.host + req.raw.url, { method: req.method, headers, body }));
    res.code(r.status); r.headers.forEach((v, k) => { if (k !== "set-cookie") res.header(k, v); });
    const cookies = r.headers.getSetCookie(); if (cookies.length) res.header("set-cookie", cookies);
    res.send(await r.text());
  }
}

const passes = (payload: Buffer | string, headers: any) => { try { new Webhook(SECRET).verify(payload, headers); return true; } catch (e) { if (e instanceof WebhookVerificationError) return false; throw e; } };

@ApiTags("demo")
@Controller()
export class AppController {
  @Post("webhooks/tracker")
  @HttpCode(200)
  @ApiOperation({ operationId: "trackerInbound", summary: "Inbound tracker webhook", description: "Verified over the raw bytes." })
  @ApiResponse({ status: 200, description: "Accepted" })
  tracker(@Req() req: any) {
    if (!req.rawBody) throw new UnauthorizedException("no raw body");
    const raw = passes(req.rawBody, req.headers);
    // Proof only: would a re-serialized parsed body have verified?
    console.log(JSON.stringify({ id: req.headers["webhook-id"], bytes: req.rawBody.length, verifyRawBytes: raw, verifyReserialized: passes(JSON.stringify(req.body), req.headers) }));
    if (!raw) throw new UnauthorizedException("bad signature");
    return { ok: true };
  }

  @Post("echo")
  @ApiOperation({ operationId: "echo", summary: "Normal JSON route", description: "zod-validated body." })
  @ApiResponse({ status: 201, description: "Parsed body" })
  echo(@Body({ schema: z.object({ n: z.number(), s: z.string() }) }) body: { n: number; s: string }) { return { parsed: body, type: typeof body.n }; }
}

// Built-in decorator variant, used only to observe what it does.
@ApiTags("webhooks")
@Controller("decorator-hooks")
export class DecoratorHooksController {
  @Post("user-created")
  @ApiWebhook("user.created")
  @ApiOperation({ operationId: "userCreatedHook", summary: "user.created event", description: "Declared with @ApiWebhook." })
  @ApiResponse({ status: 200, description: "Delivery accepted" })
  userCreated(@Body({ schema: events["user.created"] }) body: unknown) { return { servedAsRealRoute: true, body }; }
}
