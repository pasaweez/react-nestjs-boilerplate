import Ajv from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { readFileSync } from "node:fs";
const ts = "2026-12-22T10:00:00Z";
const cases = {
  "webhook.test": [{ type: "webhook.test", timestamp: ts, data: { message: "hi" } }, { type: "webhook.test", timestamp: ts, data: { message: "" } }],
  "user.created": [{ type: "user.created", timestamp: ts, data: { id: "u1", email: "a@example.com", name: null } }, { type: "user.created", timestamp: ts, data: { id: "u1", email: "nope", name: null } }],
};
for (const f of ["config", "post", "decorator"]) {
  const doc = JSON.parse(readFileSync(`out/openapi.${f}.json`));
  for (const [name, item] of Object.entries(doc.webhooks)) {
    const ajv = new Ajv({ strict: false, allErrors: true }); addFormats(ajv);
    const v = ajv.compile(item.post.requestBody.content["application/json"].schema);
    for (const [i, p] of cases[name].entries()) console.log(f, name, i ? "bad " : "good", v(p), v.errors?.map((e) => `${e.instancePath} ${e.message.slice(0, 40)}`).join("; ") ?? "");
  }
}
