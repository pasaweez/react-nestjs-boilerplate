// Baseline: the hand-written jose guard (validator from security.md), RS256 allow-list, iss, aud, typ, required exp+sub. No DB call.
import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common";
import { jwtVerify, SignJWT, generateKeyPair } from "jose";
const { publicKey, privateKey } = await generateKeyPair("RS256", { modulusLength: 2048 });
export const mintJoseToken = (sub: string) => new SignJWT({}).setProtectedHeader({ alg: "RS256", typ: "at+jwt" }).setSubject(sub).setIssuer("ba-spike").setAudience("ba-spike-api").setIssuedAt().setExpirationTime("15m").sign(privateKey);
@Injectable()
export class JoseGuard implements CanActivate {
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest();
    const h: string = req.headers.authorization ?? "";
    const m = /^Bearer (.+)$/.exec(h);
    if (!m) return false;
    try { const { payload } = await jwtVerify(m[1], publicKey, { algorithms: ["RS256"], issuer: "ba-spike", audience: "ba-spike-api", typ: "at+jwt", requiredClaims: ["exp", "sub"] }); req.user = { id: payload.sub }; return true; } catch { return false; }
  }
}
