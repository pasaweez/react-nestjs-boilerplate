// Static server for the SPA, listens on all loopback names (localhost and 127.0.0.1 share the port, different "sites").
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const dir = path.dirname(fileURLToPath(import.meta.url));
http.createServer((q, s) => { const f = q.url.startsWith("/spa.js") ? "spa.js" : "index.html"; s.writeHead(200, { "content-type": f.endsWith("js") ? "text/javascript" : "text/html" }); s.end(fs.readFileSync(path.join(dir, f))); }).listen(+(process.env.SPA_PORT ?? 57020), "0.0.0.0", () => console.log("spa up"));
