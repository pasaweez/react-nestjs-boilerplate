import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
const tsc = (cfg: string) => { try { execFileSync("node_modules/.bin/tsc", ["-p", `test/negative/${cfg}`], { encoding: "utf8", stdio: "pipe" }); return { code: 0, out: "" }; } catch (e: any) { return { code: e.status, out: String(e.stdout) }; } };
describe("ADR-0027 compile check", () => {
  it("a class with all methods compiles", () => expect(tsc("tsconfig.good.json").code).toBe(0));
  it("a class missing an interface method fails tsc with TS2420", () => { const r = tsc("tsconfig.bad-missing-method.json"); console.log(r.out.trim()); expect(r.code).not.toBe(0); expect(r.out).toMatch(/TS2420/); });
});
