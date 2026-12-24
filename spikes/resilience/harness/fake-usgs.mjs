// Fake USGS feed. Port 56201. Control: POST /ctl {mode, delayMs}; GET /stats; POST /reset.
// Modes: ok | s503 | s404 | badjson | badshape
import http from 'node:http';
import fs from 'node:fs';
const fixture = fs.readFileSync(new URL('../fixture/all_hour.geojson', import.meta.url), 'utf8');
let mode = 'ok', delayMs = 0, hits = 0;
const send = (res, code, body, type = 'application/json') => { res.writeHead(code, { 'content-type': type }); res.end(body); };
http.createServer((req, res) => {
  if (req.url === '/stats') return send(res, 200, JSON.stringify({ hits, mode, delayMs }));
  if (req.method === 'POST' && req.url === '/reset') { mode = 'ok'; delayMs = 0; hits = 0; return send(res, 200, '{}'); }
  if (req.method === 'POST' && req.url === '/ctl') {
    let b = ''; req.on('data', (c) => (b += c));
    return req.on('end', () => { const j = JSON.parse(b); if (j.mode) mode = j.mode; if (j.delayMs !== undefined) delayMs = j.delayMs; send(res, 200, '{}'); });
  }
  if (req.url.startsWith('/feed')) {
    hits++;
    const m = mode;
    setTimeout(() => {
      if (m === 's503') return send(res, 503, '{"error":"unavailable"}');
      if (m === 's404') return send(res, 404, '{"error":"nope"}');
      if (m === 'badjson') return send(res, 200, '{"type":"FeatureCollection","features":[');
      if (m === 'badshape') return send(res, 200, '{"type":"FeatureCollection","features":[{"type":"Feature","properties":{"mag":"big"},"geometry":null,"id":1}]}');
      send(res, 200, fixture);
    }, delayMs);
    return;
  }
  send(res, 404, '{}');
}).listen(Number(process.env.FAKE_PORT ?? 56201), '0.0.0.0', () => console.log('fake usgs up'));
