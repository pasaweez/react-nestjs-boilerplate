// Forwards /api/auth/* and the well-known documents Better Auth owns to auth.handler. Public: Better Auth does its own checks.
import { All, Controller, Inject, Req, Res } from "@nestjs/common";
import { Public } from "../common/public.decorator.js";
import { AUTH } from "../common/session.guard.js";
export async function toWebRequest(req: any): Promise<Request> {
  const raw = req.raw ?? req; const headers = new Headers(); for (const [k, v] of Object.entries(raw.headers)) if (typeof v === "string") headers.set(k, v);
  const hasBody = !["GET", "HEAD"].includes(req.method);
  let body: any; if (hasBody && req.body !== undefined) body = typeof req.body === "string" ? req.body : /urlencoded/.test(raw.headers["content-type"] ?? "") ? new URLSearchParams(req.body).toString() : JSON.stringify(req.body);
  return new Request("http://" + (raw.headers.host ?? "localhost") + raw.url, { method: req.method, headers, body });
}
export async function send(res: any, r: Response) {
  const text = await r.text(); res.code(r.status); r.headers.forEach((v, k) => { if (k !== "set-cookie") res.header(k, v); });
  const sc = r.headers.getSetCookie(); if (sc.length) res.header("set-cookie", sc); res.send(text);
}
@Controller() @Public()
export class AuthController {
  constructor(@Inject(AUTH) private auth: any) {}
  @All("api/auth/*") async a(@Req() req: any, @Res() res: any) { if (req.method === "TRACE") return res.code(405).send(); return send(res, await this.auth.handler(await toWebRequest(req))); }
  @All(".well-known/oauth-authorization-server/api/auth") async asm(@Req() req: any, @Res() res: any) { if (req.method === "TRACE") return res.code(405).send(); return send(res, await this.auth.handler(await toWebRequest(req))); }
}
