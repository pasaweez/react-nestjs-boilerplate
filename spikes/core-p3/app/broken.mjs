import { readFileSync, writeFileSync } from "node:fs";
const d = JSON.parse(readFileSync("out/openapi.config.json"));
const op = d.webhooks["webhook.test"].post;
op.bogus = 1; op.requestBody.content["application/json"].schema.type = "strin";
writeFileSync("out/openapi.broken.json", JSON.stringify(d));
