// "Second service" (worker / MCP server stand-in): knows only the JWKS URL, issuer and audience. No DB, no Better Auth import.
import readline from "node:readline";
import { createRemoteJWKSet, jwtVerify } from "jose";
const [jwksUrl, issuer, audience] = process.argv.slice(2);
const JWKS = createRemoteJWKSet(new URL(jwksUrl), { cooldownDuration: 0 });
readline.createInterface({ input: process.stdin }).on("line", async (l) => {
  const { id, token, plusMinutes = 0 } = JSON.parse(l);
  try { const { payload } = await jwtVerify(token, JWKS, { issuer, audience, requiredClaims: ["exp", "sub"], currentDate: new Date(Date.now() + plusMinutes * 60000) }); console.log(JSON.stringify({ id, ok: true, sub: payload.sub })); }
  catch (e) { console.log(JSON.stringify({ id, ok: false, code: e.code ?? e.name })); }
});
