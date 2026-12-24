// MCP server (official TS SDK v2, stateless Streamable HTTP) on the same Nest app. Two ways in: OAuth access token (JWT, checked locally against JWKS) or API key.
import { All, Controller, Inject, Req, Res } from "@nestjs/common";
import { AllowAnonymous } from "@thallesp/nestjs-better-auth";
import { requireMcpAuth } from "@better-auth/mcp";
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import * as z from "zod";
import { AUTH } from "./events.gateway.js";
import { MCP_RESOURCE } from "./auth.js";

const BASE = new URL(MCP_RESOURCE).origin;
async function toWebRequest(req: any): Promise<Request> { // Fastify and Express both hand us a parsed JSON body
  const raw = req.raw ?? req; const headers = new Headers(); for (const [k, v] of Object.entries(raw.headers)) if (typeof v === "string") headers.set(k, v);
  const hasBody = !["GET", "HEAD"].includes(req.method);
  return new Request(BASE + (raw.originalUrl ?? raw.url), { method: req.method, headers, body: hasBody && req.body !== undefined ? JSON.stringify(req.body) : undefined });
}
async function send(res: any, r: Response) {
  const text = await r.text(); const isFastify = typeof res.code === "function";
  if (isFastify) { res.code(r.status); r.headers.forEach((v, k) => res.header(k, v)); res.send(text); } else { res.status(r.status); r.headers.forEach((v, k) => res.setHeader(k, v)); res.send(text); }
}

@Controller()
@AllowAnonymous()
export class McpController {
  private mcp = createMcpHandler(() => {
    const server = new McpServer({ name: "weather-mcp", version: "1.0.0" });
    server.registerTool("forecast", { description: "Forecast for a Bangkok district", inputSchema: z.object({ place: z.string() }) }, async ({ place }) => ({ content: [{ type: "text", text: `Forecast for ${place}: 33C, humid` }] }));
    return server;
  }, { legacy: "reject" });
  private oauth: (r: Request) => Promise<Response>;
  constructor(@Inject(AUTH) private auth: any) {
    this.oauth = requireMcpAuth(auth, (request: Request) => this.mcp.fetch(request), { resource: MCP_RESOURCE });
  }
  @All("mcp") async handle(@Req() req: any, @Res() res: any) {
    const request = await toWebRequest(req); const authz = request.headers.get("authorization") ?? ""; const key = request.headers.get("x-api-key") ?? (/^Bearer (zs_.+)$/.exec(authz)?.[1] ?? null);
    if (key) { // API-key path: outside the MCP OAuth flow
      const v = await this.auth.api.verifyApiKey({ body: { key } }).catch(() => ({ valid: false }));
      if (!v.valid) return send(res, new Response(JSON.stringify({ error: "invalid_api_key" }), { status: 401, headers: { "content-type": "application/json" } }));
      return send(res, await this.mcp.fetch(request));
    }
    return send(res, await this.oauth(request));
  }
  // Discovery documents live at the site root, outside Better Auth's /api/auth base path, so Nest forwards them to auth.handler.
  @All(".well-known/oauth-protected-resource") async prm(@Req() req: any, @Res() res: any) { return send(res, await this.auth.handler(await toWebRequest(req))); }
  @All(".well-known/oauth-protected-resource/mcp") async prm2(@Req() req: any, @Res() res: any) { return send(res, await this.auth.handler(await toWebRequest(req))); }
  @All(".well-known/oauth-authorization-server/api/auth") async asm(@Req() req: any, @Res() res: any) { return send(res, await this.auth.handler(await toWebRequest(req))); }
  @All(".well-known/openid-configuration/api/auth") async oidc(@Req() req: any, @Res() res: any) { return send(res, await this.auth.handler(await toWebRequest(req))); }
}
